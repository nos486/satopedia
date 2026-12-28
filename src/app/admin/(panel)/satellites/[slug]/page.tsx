import Link from "next/link";
import { notFound } from "next/navigation";
import { ContentForm } from "@/admin/content-form";
import type { SearchParams } from "@/admin/pagination";
import { DeleteSatelliteForm, SatelliteForm } from "@/admin/satellite-form";
import { text } from "@/admin/text";
import { buttonClass, Ltr, PageTitle } from "@/admin/ui";
import { getDb } from "@/db";
import { photoAddress } from "@/lib/satellites";
import { subjectOf } from "@/lib/spacecraft";
import { MODELS } from "@/models/catalog";
import { findSubject, getContent } from "@/server/content";
import { readArticle } from "@/server/public";
import { getSatellite } from "@/server/satellites";
import { requireAdmin } from "@/server/session";

/** Everything an admin can change about a satellite or fleet. Facts can be edited only in the geostationary ring. */
export default async function EditSatellitePage({
  params,
  searchParams,
}: {
  params: Promise<{ slug: string }>;
  searchParams: Promise<SearchParams>;
}) {
  await requireAdmin();
  const { slug } = await params;
  const db = getDb();
  const subject = await findSubject(db, slug);
  if (!subject) notFound();
  const [satellite, row, article] = await Promise.all([
    getSatellite(db, slug),
    getContent(db, slug),
    subject.geostationary && subject.noradId === null ? null : readArticle(subjectOf(subject)),
  ]);
  const automatic = article?.textFa ?? article?.textEn;
  const photo = row?.photo ?? (row?.hidePhoto ? null : article?.photo);
  const withTexts = !subject.geostationary;
  const content = (
    <section>
      <h2 className="mb-4 text-lg font-bold">{text.content.title(withTexts)}</h2>
      <div className="grid gap-8 lg:grid-cols-[1fr_20rem]">
        <ContentForm slug={slug} row={row} withTexts={withTexts} models={MODELS} />
        <aside className="space-y-4 text-sm text-muted">
          {photo ? (
            // eslint-disable-next-line @next/next/no-img-element -- the site's own copy, already small
            <img src={photoAddress(photo)} alt={text.content.currentPhoto} className="w-full" />
          ) : (
            <p>{text.content.noPhoto}</p>
          )}
          <p className="font-bold">{text.content.automaticText}</p>
          <p dir="auto" className="whitespace-pre-line">
            {automatic ?? text.common.none}
          </p>
        </aside>
      </div>
    </section>
  );
  const facts = (
    <section>
      <h2 className="mb-4 text-lg font-bold">{text.satellites.facts}</h2>
      {satellite ? (
        <SatelliteForm satellite={satellite} saved={(await searchParams).saved === "1"} />
      ) : (
        <p className="max-w-3xl text-muted">{text.satellites.factsElsewhere}</p>
      )}
    </section>
  );
  return (
    <>
      <PageTitle
        action={
          <Link href={`/fa/satellites/${slug}`} className={buttonClass.secondary}>
            {text.content.view}
          </Link>
        }
      >
        <Ltr>{subject.name}</Ltr>
      </PageTitle>
      <div className="space-y-12">
        {/* What an admin can change here comes first. */}
        {satellite ? facts : content}
        {satellite ? content : facts}
      </div>
      {satellite ? <DeleteSatelliteForm slug={slug} /> : null}
    </>
  );
}
