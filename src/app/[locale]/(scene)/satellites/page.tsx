import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { ScenePage } from "@/components/explorer/scene-page";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("home.satellites");
  return { title: t("title"), description: t("description") };
}

export default async function SatellitesPage() {
  const t = await getTranslations("home.satellites");
  return <ScenePage title={t("title")} start="list" />;
}
