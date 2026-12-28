import type { MDXComponents } from "mdx/types";
import type { Metadata } from "next";
import { getLocale, getTranslations } from "next-intl/server";
import { notFound } from "next/navigation";
import { ClientMessages } from "@/components/client-messages";
import { LnbLab } from "@/components/lab/lnb-lab";
import { PageIntro, styles } from "@/components/ui";
import { Link } from "@/i18n/navigation";
import { isLesson, LESSONS, lessonText } from "@/lessons";
import { BandActivity, BitRateActivity, DiseqcActivity, OrbitActivity } from "@/lessons/activities";

type Props = PageProps<"/[locale]/learn/[slug]">;

export const dynamicParams = false;
export const generateStaticParams = () => LESSONS.map((slug) => ({ slug }));

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params;
  if (!isLesson(slug)) return {};
  const t = await getTranslations("learn.lessons");
  return { title: t(`${slug}.title`), description: t(`${slug}.summary`) };
}

const components: MDXComponents = {
  h2: (props) => <h2 className="mt-10 mb-3 text-2xl font-bold" {...props} />,
  p: (props) => <p className="my-4 max-w-prose text-lg" {...props} />,
  ul: (props) => <ul className="my-4 max-w-prose list-disc space-y-2 ps-6 text-lg" {...props} />,
  ol: (props) => <ol className="my-4 max-w-prose list-decimal space-y-2 ps-6 text-lg" {...props} />,
  a: ({ href = "", children }) => (
    <Link href={href} className={styles.link}>
      {children}
    </Link>
  ),
  OrbitActivity,
  BandActivity,
  BitRateActivity,
  DiseqcActivity,
  LnbLab: () => (
    <div className="my-10">
      <LnbLab />
    </div>
  ),
};

export default async function LessonPage({ params }: Props) {
  const { slug } = await params;
  if (!isLesson(slug)) notFound();
  const [t, locale] = await Promise.all([getTranslations("learn"), getLocale()]);
  const { default: Text } = await lessonText[locale][slug]();
  const next = LESSONS[LESSONS.indexOf(slug) + 1];

  return (
    <>
      <p className="mb-6">
        <Link href="/learn" className={styles.link}>
          {t("all")}
        </Link>
      </p>
      <PageIntro title={t(`lessons.${slug}.title`)}>{t(`lessons.${slug}.summary`)}</PageIntro>
      <ClientMessages of={["activities", "lnb", "scene"]}>
        <article>
          <Text components={components} />
        </article>
      </ClientMessages>
      {next && (
        <p className="mt-14 border-t border-line pt-6 text-lg">
          {t("next")}{" "}
          <Link href={`/learn/${next}`} className={styles.link}>
            {t(`lessons.${next}.title`)}
          </Link>
        </p>
      )}
    </>
  );
}
