import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { ClientMessages } from "@/components/client-messages";
import { ModelGallery } from "@/components/models/model-gallery";
import { PageIntro } from "@/components/ui";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("sections.models");
  return { title: t("title"), description: t("description") };
}

export default async function ModelsPage({ searchParams }: PageProps<"/[locale]/models">) {
  const [t, { m }] = await Promise.all([getTranslations(), searchParams]);
  return (
    <>
      <PageIntro title={t("sections.models.title")}>{t("models.intro")}</PageIntro>
      <ClientMessages of={["scene", "models"]}>
        <ModelGallery start={typeof m === "string" ? m : ""} />
      </ClientMessages>
    </>
  );
}
