import Link from "next/link";
import type { ReactNode } from "react";
import { LocalTime } from "@/admin/local-time";
import { ReviewForm, SyncAllButton, SyncButton, SyncUpload } from "@/admin/sync-forms";
import { fieldName, text } from "@/admin/text";
import { Ltr, Notice, PageTitle, Table } from "@/admin/ui";
import { getDb } from "@/db";
import { SYNC_SOURCES } from "@/db/options";
import { orbits, satellites } from "@/db/schema";
import { countGaps, findDuplicates, findMisplaced, findUncovered, GAP_FIELDS } from "@/server/catalogue";
import type { Satellite } from "@/server/changes";
import { requireAdmin } from "@/server/session";
import { CELESTRAK_URL } from "@/server/sync/celestrak";
import { GCAT_URLS } from "@/server/sync/gcat";
import type { Review } from "@/server/sync/plan";
import { listReviews } from "@/server/sync/review";
import { VISUAL_URL } from "@/server/sync/sky";
import { lastRuns, nextFetchAt, type SyncRun, type SyncSource } from "@/server/sync/run";

const SHOWN = 100;
const link = "text-signal underline underline-offset-4";

export default async function SyncPage() {
  await requireAdmin();
  const db = getDb();
  const [runs, reviews, rows, misplaced, orbitCount, uncovered] = await Promise.all([
    Promise.all(SYNC_SOURCES.map(async (source) => ({ source, runs: await lastRuns(db, source, 5) }))),
    listReviews(db),
    db.select().from(satellites),
    findMisplaced(db),
    db.$count(orbits),
    findUncovered(db),
  ]);
  const bySlug = new Map(rows.map((row) => [row.slug, row]));
  const duplicates = findDuplicates(rows);
  const gaps = countGaps(rows.filter((row) => row.status !== "retired"));

  return (
    <>
      <PageTitle>{text.sync.title}</PageTitle>
      <p className="max-w-3xl text-muted">{text.sync.intro}</p>
      <div className="mt-6">
        <SyncAllButton />
      </div>
      <div className="mt-6 grid gap-4 lg:grid-cols-2">
        {runs.map((item) => (
          <SourceCard key={item.source} {...item} />
        ))}
      </div>
      <details className="mt-4 border border-line p-4">
        <summary>{text.sync.upload}</summary>
        <p className="mt-3 text-muted">{text.sync.uploadHint}</p>
        <ul className="mt-2 grid gap-1">
          {[...Object.values(GCAT_URLS), CELESTRAK_URL, VISUAL_URL].map((url) => (
            <li key={url} className="overflow-x-auto">
              <a href={url} rel="noreferrer" className={link}>
                <Ltr>{url}</Ltr>
              </a>
            </li>
          ))}
        </ul>
        <SyncUpload />
      </details>

      <Section title={text.sync.review} count={reviews.length} hint={text.sync.reviewHint} empty={text.sync.reviewEmpty}>
        <ul className="grid gap-4">
          {reviews.slice(0, SHOWN).map((item) => (
            <li key={item.id} className="border border-line p-4">
              <ReviewItem item={item} bySlug={bySlug} />
            </li>
          ))}
        </ul>
        <More count={reviews.length - SHOWN} />
      </Section>

      <Section
        title={text.sync.duplicates}
        count={duplicates.length}
        hint={text.sync.duplicatesHint}
        empty={text.sync.duplicatesEmpty}
      >
        <ul className="grid gap-2">
          {duplicates.slice(0, SHOWN).map(([a, b]) => (
            <li key={`${a.slug} ${b.slug}`} className="flex flex-wrap gap-x-6">
              <SatelliteLink satellite={a} />
              <SatelliteLink satellite={b} />
            </li>
          ))}
        </ul>
        <More count={duplicates.length - SHOWN} />
      </Section>

      <Section
        title={text.sync.misplaced}
        count={misplaced.length}
        hint={text.sync.misplacedHint}
        empty={orbitCount === 0 ? text.sync.misplacedUnchecked : text.sync.misplacedEmpty}
      >
        <Table head={[text.fields.satelliteSlug, text.sync.measured, text.sync.drift, text.sync.measuredAt]}>
          {misplaced.slice(0, SHOWN).map(({ satellite, longitude, drift, epoch }) => (
            <tr key={satellite.slug}>
              <td>
                <SatelliteLink satellite={satellite} />
              </td>
              <td>
                <Ltr>{longitude.toFixed(2)}</Ltr>
              </td>
              <td>
                <Ltr>{drift.toFixed(2)}</Ltr>
              </td>
              <td>
                <LocalTime iso={epoch} />
              </td>
            </tr>
          ))}
        </Table>
        <More count={misplaced.length - SHOWN} />
      </Section>

      <Section
        title={text.sync.gaps}
        count={Object.values(gaps).some((count) => count > 0) ? null : 0}
        hint={text.sync.gapsHint}
        empty={text.sync.gapsEmpty}
      >
        <Table head={[text.sync.gapsMissing, ""]}>
          {GAP_FIELDS.filter((field) => gaps[field] > 0).map((field) => (
            <tr key={field}>
              <td>{fieldName(field)}</td>
              <td>{gaps[field]}</td>
            </tr>
          ))}
        </Table>
        <p className="mt-4">
          <a href="/api/admin/gaps" download className={link}>
            {text.sync.gapsDownload}
          </a>
        </p>
      </Section>

      <Section
        title={text.sync.uncovered}
        count={uncovered.length}
        hint={text.sync.uncoveredHint}
        empty={text.sync.uncoveredEmpty}
      >
        <a href="/api/admin/gaps?kind=coverage" download className={link}>
          {text.sync.uncoveredDownload}
        </a>
      </Section>
    </>
  );
}

function SourceCard({ source, runs }: { source: SyncSource; runs: SyncRun[] }) {
  const last = runs[0];
  const next = nextFetchAt(source, runs);
  const paused = runs.length >= 3 && runs.slice(0, 3).every((run) => run.status === "failed");
  return (
    <section className="border border-line p-4">
      <h2 className="text-lg font-bold">
        <bdi>{text.sync.sources[source].name}</bdi>
      </h2>
      <p className="mt-1 text-muted">{text.sync.sources[source].gives}</p>
      <div className="my-4">
        {last ? (
          <>
            <p>
              {text.sync.status[last.status]} <LocalTime iso={new Date(last.startedAt).toISOString()} />
            </p>
            {last.error ? <p dir="ltr">{last.error}</p> : null}
            <dl className="mt-2 flex flex-wrap gap-x-6 gap-y-2">
              {Object.entries(last.counts ?? {}).map(([name, count]) => (
                <div key={name}>
                  <dt className="text-sm text-muted">{text.sync.counts[name] ?? name}</dt>
                  <dd className="text-xl font-bold">{count}</dd>
                </div>
              ))}
            </dl>
          </>
        ) : (
          <p>{text.sync.never}</p>
        )}
      </div>
      {paused ? <Notice kind="warning">{text.sync.paused}</Notice> : null}
      {next ? (
        <p className="mb-3 text-sm text-muted">
          {text.sync.wait} <LocalTime iso={new Date(next).toISOString()} />
        </p>
      ) : null}
      <SyncButton source={source} disabled={next !== null} />
    </section>
  );
}

function Section(props: { title: string; count: number | null; hint: string; empty: string; children: ReactNode }) {
  return (
    <section className="mt-12">
      <h2 className="text-lg font-bold">
        {props.title} {props.count ? <span className="text-muted">{props.count}</span> : null}
      </h2>
      {props.count === 0 ? (
        <p className="mt-2 text-muted">{props.empty}</p>
      ) : (
        <>
          <p className="mt-1 mb-4 max-w-3xl text-muted">{props.hint}</p>
          {props.children}
        </>
      )}
    </section>
  );
}

const More = ({ count }: { count: number }) =>
  count > 0 ? <p className="mt-2 text-muted">{text.import.more(count)}</p> : null;

const summary = (name: string, position: number, launch: string | null) =>
  [name, `${position}°`, launch].filter(Boolean).join(", ");

function SatelliteLink({ satellite: s }: { satellite: Satellite }) {
  return (
    <Link href={`/admin/satellites/${s.slug}`} className={link}>
      <Ltr>{summary(s.nameEn, s.orbitalPosition, s.launchDate)}</Ltr>
    </Link>
  );
}

function ReviewItem({ item, bySlug }: { item: Review; bySlug: Map<string, Satellite> }) {
  const slugs = item.kind === "match" ? item.data.candidates : [item.data.slug];
  const related = slugs.flatMap((slug) => bySlug.get(slug) ?? []);
  const options =
    item.kind === "match"
      ? [
          ...related.map((s) => ({ value: `same:${s.slug}`, label: text.sync.same(s.nameEn) })),
          { value: "new", label: text.sync.isNew },
        ]
      : [{ value: "retired", label: text.sync.retired }];
  return (
    <>
      <p>{text.sync[item.kind]}</p>
      {item.kind === "match" ? (
        <p className="font-bold">
          <Ltr>{summary(item.data.source.name, item.data.source.position, item.data.source.launchDate)}</Ltr>
        </p>
      ) : null}
      <p className="mt-1 mb-3 flex flex-wrap gap-x-6">
        {related.map((s) => (
          <SatelliteLink key={s.slug} satellite={s} />
        ))}
      </p>
      <ReviewForm id={item.id} options={[...options, { value: "dismiss", label: item.kind === "match" ? text.sync.dismiss : text.sync.keep }]} />
    </>
  );
}
