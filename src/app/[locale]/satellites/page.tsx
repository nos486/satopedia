import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { ClientMessages } from "@/components/client-messages";
import { SatelliteBrowser } from "@/components/satellite-browser";
import { Notice, PageIntro, styles } from "@/components/ui";
import { Link } from "@/i18n/navigation";
import { readSatellites } from "@/server/public";

export const dynamic = "force-dynamic";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("sections.satellites");
  return { title: t("title"), description: t("description") };
}

export default async function SatellitesPage({ searchParams }: PageProps<"/[locale]/satellites">) {
  const [t, satellites, params] = await Promise.all([getTranslations(), readSatellites(), searchParams]);
  const text = (key: string) => (typeof params[key] === "string" ? params[key] : "");

  return (
    <>
      <PageIntro title={t("sections.satellites.title")}>{t("satellites.intro")}</PageIntro>
      <p className="-mt-4 mb-10">
        <Link href="/satellites/all" className={styles.primary}>
          {t("satellites.allLink")}
        </Link>
      </p>
      {satellites === null ? (
        <Notice tone="alert">{t("satellites.unavailable")}</Notice>
      ) : satellites.length === 0 ? (
        <Notice>{t("satellites.empty")}</Notice>
      ) : (
        <ClientMessages of={["satellites", "satelliteStatus", "purpose"]}>
          <SatelliteBrowser
            satellites={satellites}
            initial={{
              q: text("q"),
              band: text("band"),
              operator: text("operator"),
              position: text("position"),
              status: text("status"),
              purpose: text("purpose"),
            }}
          />
        </ClientMessages>
      )}
    </>
  );
}
