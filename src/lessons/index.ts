import type { MDXContent } from "mdx/types";
import type { Locale } from "@/i18n/routing";

/** In reading order. Titles and summaries are in messages/*.json, the text in content/lessons. */
export const LESSONS = ["orbit", "lnb", "bands", "transponder", "diseqc"] as const;
export type Lesson = (typeof LESSONS)[number];

type Module = Promise<{ default: MDXContent }>;

// Written out, so that a lesson that is missing in one language fails the build.
export const lessonText: Record<Locale, Record<Lesson, () => Module>> = {
  fa: {
    orbit: () => import("../../content/lessons/fa/orbit.mdx"),
    lnb: () => import("../../content/lessons/fa/lnb.mdx"),
    bands: () => import("../../content/lessons/fa/bands.mdx"),
    transponder: () => import("../../content/lessons/fa/transponder.mdx"),
    diseqc: () => import("../../content/lessons/fa/diseqc.mdx"),
  },
  en: {
    orbit: () => import("../../content/lessons/en/orbit.mdx"),
    lnb: () => import("../../content/lessons/en/lnb.mdx"),
    bands: () => import("../../content/lessons/en/bands.mdx"),
    transponder: () => import("../../content/lessons/en/transponder.mdx"),
    diseqc: () => import("../../content/lessons/en/diseqc.mdx"),
  },
};

export const isLesson = (slug: string): slug is Lesson => LESSONS.some((lesson) => lesson === slug);
