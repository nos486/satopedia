import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { Suspense } from "react";
import { ClientMessages } from "@/components/client-messages";
import { AlignTool } from "@/components/dish/align-tool";
import { PageIntro } from "@/components/ui";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("sections.align");
  return { title: t("title"), description: t("description") };
}

export default async function AlignPage() {
  const t = await getTranslations();
  return (
    <>
      <PageIntro title={t("sections.align.title")}>{t("align.intro")}</PageIntro>
      <ClientMessages of={["align", "look", "place", "satellitePicker", "scene", "suggestions"]}>
        <Suspense fallback={<div className="min-h-[40rem]" />}>
          <AlignTool />
        </Suspense>
      </ClientMessages>
    </>
  );
}
