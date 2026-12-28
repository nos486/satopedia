import type { Metadata } from "next";
import { useTranslations } from "next-intl";
import { getTranslations } from "next-intl/server";
import { Link } from "@/i18n/navigation";
import type { SectionKey } from "./sections";

export async function sectionPlaceholderMetadata(section: SectionKey): Promise<Metadata> {
  const t = await getTranslations("sections");
  return {
    title: t(`${section}.title`),
    description: t(`${section}.description`),
    robots: { index: false },
  };
}

/** Stands in for a section until the stage that builds it. */
export function SectionPlaceholder({ section }: { section: SectionKey }) {
  const t = useTranslations();

  return (
    <>
      <h1 className="text-3xl font-bold sm:text-4xl">{t(`sections.${section}.title`)}</h1>
      <p className="mt-4 max-w-prose text-lg text-muted">{t(`sections.${section}.description`)}</p>
      <p className="mt-10 border-s-4 border-signal bg-panel p-5">{t("underConstruction.message")}</p>
      <Link href="/" className="mt-6 inline-block py-2 text-signal underline underline-offset-4">
        {t("underConstruction.backHome")}
      </Link>
    </>
  );
}
