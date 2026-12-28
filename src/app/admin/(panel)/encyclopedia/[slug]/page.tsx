import Link from "next/link";
import { notFound } from "next/navigation";
import { ContentForm } from "@/admin/content-form";
import { text } from "@/admin/text";
import { buttonClass, Ltr, PageTitle } from "@/admin/ui";
import { photoAddress } from "@/components/article";
import { getDb } from "@/db";
import { subjectOf } from "@/lib/spacecraft";
import { findSubject, getContent } from "@/server/content";
import { readArticle } from "@/server/public";
import { requireAdmin } from "@/server/session";

export default async function EditContentPage({ params }: { params: Promise<{ slug: string }> }) {
  await requireAdmin();
  const { slug } = await params;
  const db = getDb();
  const subject = await findSubject(db, slug);
  if (!subject) notFound();
  const [row, article] = await Promise.all([
    getContent(db, slug),
    subject.geostationary && subject.noradId === null ? null : readArticle(subjectOf(subject)),
  ]);
  const automatic = article?.textFa ?? article?.textEn;
  const photo = row?.photo ?? (row?.hidePhoto ? null : article?.photo);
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
      {subject.geostationary ? (
        <p className="mb-6">
          <Link href={`/admin/satellites/${slug}`} className="text-signal underline underline-offset-4">
            {text.content.textsElsewhere}
          </Link>
        </p>
      ) : null}
      <div className="grid gap-8 lg:grid-cols-[1fr_20rem]">
        {/* No models are offered until the list of 3D models is part of the site. */}
        <ContentForm slug={slug} row={row} withTexts={!subject.geostationary} models={[]} />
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
    </>
  );
}
