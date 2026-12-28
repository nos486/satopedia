import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { ClientMessages } from "@/components/client-messages";
import { LnbLab } from "@/components/lab/lnb-lab";
import { PolarizationLab } from "@/components/lab/polarization-lab";
import { PageIntro, styles } from "@/components/ui";
import { Link } from "@/i18n/navigation";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("sections.polarization");
  return { title: t("title"), description: t("description") };
}

export default async function PolarizationPage() {
  const t = await getTranslations();
  return (
    <>
      <PageIntro title={t("sections.polarization.title")}>{t("lab.intro")}</PageIntro>
      <ClientMessages of={["lab", "lnb", "scene"]}>
        <PolarizationLab />
        <section className="mt-20" aria-labelledby="lnb-title">
          <h2 id="lnb-title" className="text-2xl font-bold sm:text-3xl">
            {t("lab.lnbTitle")}
          </h2>
          <p className="mt-3 mb-8 max-w-prose text-muted">{t("lab.lnbIntro")}</p>
          <LnbLab />
        </section>
      </ClientMessages>
      <p className="mt-14">
        <Link href="/learn/lnb" className={styles.link}>
          {t("lab.toLesson")}
        </Link>
      </p>
    </>
  );
}
