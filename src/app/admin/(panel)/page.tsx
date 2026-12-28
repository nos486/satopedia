import { count, eq, isNotNull } from "drizzle-orm";
import Link from "next/link";
import { text } from "@/admin/text";
import { Notice, PageTitle } from "@/admin/ui";
import { getDb } from "@/db";
import { SYNC_SOURCES } from "@/db/options";
import { articles, coverage, photos, reviewItems, satellites, spacecraft, syncRuns } from "@/db/schema";
import { requireAdmin } from "@/server/session";
import { lastRuns } from "@/server/sync/run";

const link = "text-signal underline underline-offset-4";

export default async function AdminHome() {
  await requireAdmin();
  const db = getDb();
  const [ring, fleets, texts, pictures, coverageCount, reviews, syncCount, runs] = await Promise.all([
    db.$count(satellites),
    db.select({ members: spacecraft.members, count: count() }).from(spacecraft).groupBy(spacecraft.members),
    db.$count(articles),
    db.$count(photos, isNotNull(photos.type)),
    db.$count(coverage),
    db.$count(reviewItems, eq(reviewItems.dismissed, false)),
    db.$count(syncRuns, eq(syncRuns.status, "ok")),
    Promise.all(SYNC_SOURCES.map(async (source) => ({ source, last: (await lastRuns(db, source, 1))[0] }))),
  ]);
  const others = fleets.reduce((sum, row) => sum + (row.members ?? 1) * row.count, 0);
  const failed = runs.filter(({ last }) => last?.status === "failed");
  const numbers = [
    { label: text.home.satellites, value: ring + others },
    { label: text.home.ring, value: ring },
    { label: text.home.articles, value: texts },
    { label: text.home.photos, value: pictures },
    { label: text.home.coverage, value: coverageCount },
  ];

  return (
    <>
      <PageTitle>{text.nav.home}</PageTitle>
      {syncCount === 0 ? (
        <Notice kind="warning">
          {text.home.neverSynced}{" "}
          <Link href="/admin/sync" className={link}>
            {text.nav.sync}
          </Link>
        </Notice>
      ) : null}
      <dl className="flex flex-wrap gap-x-12 gap-y-6">
        {numbers.map(({ label, value }) => (
          <div key={label} className="flex flex-col-reverse">
            <dt className="text-muted">{label}</dt>
            <dd className="text-3xl font-bold">{value}</dd>
          </div>
        ))}
      </dl>
      <h2 className="mt-12 mb-3 text-lg font-bold">{text.home.attention}</h2>
      {reviews === 0 && failed.length === 0 ? <p className="text-muted">{text.home.nothing}</p> : null}
      <ul className="grid gap-2">
        {reviews > 0 ? (
          <li>
            <Link href="/admin/sync" className={link}>
              {text.home.reviews(reviews)}
            </Link>
          </li>
        ) : null}
        {failed.map(({ source }) => (
          <li key={source}>
            <Link href="/admin/sync" className={link}>
              {text.home.failed(text.sync.sources[source].name)}
            </Link>
          </li>
        ))}
      </ul>
    </>
  );
}
