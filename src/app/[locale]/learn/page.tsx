import type { Metadata } from "next";
import { useTranslations } from "next-intl";
import { getTranslations } from "next-intl/server";
import { PageIntro } from "@/components/ui";
import { Link } from "@/i18n/navigation";
import { LESSONS } from "@/lessons";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("sections.learn");
  return { title: t("title"), description: t("description") };
}

export default function LearnPage() {
  const t = useTranslations();
  return (
    <>
      <PageIntro title={t("sections.learn.title")}>{t("learn.intro")}</PageIntro>
      <ol className="divide-y divide-line border-y border-line">
        {LESSONS.map((lesson) => (
          <li key={lesson}>
            <Link href={`/learn/${lesson}`} className="group grid gap-1 py-6 sm:grid-cols-[18rem_1fr] sm:gap-6">
              <span className="text-xl font-bold group-hover:text-signal">{t(`learn.lessons.${lesson}.title`)}</span>
              <span className="text-muted">{t(`learn.lessons.${lesson}.summary`)}</span>
            </Link>
          </li>
        ))}
      </ol>
    </>
  );
}
