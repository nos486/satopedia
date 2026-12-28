import type { Metadata } from "next";
import { getLocale, getTranslations } from "next-intl/server";
import { notFound } from "next/navigation";
import { ScenePage } from "@/components/explorer/scene-page";
import { formatPosition, isolate, localName } from "@/lib/format";
import { wrapLongitude } from "@/lib/satellites";
import { readDetails } from "@/server/public";

export const dynamic = "force-dynamic";

type Props = PageProps<"/[locale]/satellites/[slug]">;

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const [{ slug }, locale, t, other] = await Promise.all([
    params,
    getLocale(),
    getTranslations("satellite"),
    getTranslations("spacecraft"),
  ]);
  const details = await readDetails(slug);
  if (!details || details === "missing") return {};
  const { operator, orbitalPosition } = details;
  const name = localName(details, locale);
  if (orbitalPosition === null) return { title: name, description: other("metaDescription", { name, operator }) };
  const position = formatPosition(wrapLongitude(orbitalPosition));
  return {
    title: `${name} ${position}`,
    description: t("metaDescription", { name, position: isolate(position), operator }),
  };
}

export default async function SatellitePage({ params }: Props) {
  const { slug } = await params;
  const [locale, details] = await Promise.all([getLocale(), readDetails(slug)]);
  if (details === "missing") notFound();
  // Without the database the scene still opens, and says by itself what is missing.
  return details ? <ScenePage title={localName(details, locale)} opened={details} /> : <ScenePage />;
}
