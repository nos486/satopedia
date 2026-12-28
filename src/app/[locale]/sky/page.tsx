import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { Suspense } from "react";
import { ClientMessages } from "@/components/client-messages";
import { SkyExplorer } from "@/components/sky/sky-explorer";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("sections.sky");
  return { title: t("title"), description: t("description") };
}

export default async function SkyPage() {
  return (
    <ClientMessages of={["sky", "look", "place", "scene"]}>
      {/* Reading ?sat= needs the browser, so the page itself stays the same for everyone. */}
      <Suspense fallback={<div className="min-h-[calc(100svh-8rem)]" />}>
        <SkyExplorer />
      </Suspense>
    </ClientMessages>
  );
}
