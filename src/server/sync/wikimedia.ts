import { and, eq, isNotNull, isNull, like, notLike } from "drizzle-orm";
import type { Db } from "@/db";
import { articles } from "@/db/schema";
import { nameKey } from "./identity";
import type { Fetcher } from "./run";
import { SourceError } from "./source-error";

export type Article = typeof articles.$inferSelect;
/** Something that may have an article: a satellite, or a fleet by its name. */
export type Subject = { subject: string; name: string; noradId: number | null; cosparId: string | null };

export type Item = { cospar: string; norad: number | null; image: string | null; en: string | null; fa: string | null };

const QUERY = `SELECT ?cospar ?norad ?image ?en ?fa WHERE {
  ?item wdt:P247 ?cospar.
  OPTIONAL { ?item wdt:P377 ?norad. }
  OPTIONAL { ?item wdt:P18 ?image. }
  OPTIONAL { ?en schema:about ?item; schema:isPartOf <https://en.wikipedia.org/>. }
  OPTIONAL { ?fa schema:about ?item; schema:isPartOf <https://fa.wikipedia.org/>. }
  FILTER(BOUND(?image) || BOUND(?en) || BOUND(?fa))
}`;
export const WIKIDATA_URL = `https://query.wikidata.org/sparql?format=json&query=${encodeURIComponent(QUERY)}`;

/** Fleets have no launch number to find them by. */
const FLEET_ARTICLES: Record<string, string> = {
  Starlink: "Starlink",
  OneWeb: "Eutelsat OneWeb",
  Kuiper: "Project Kuiper",
  Qianfan: "Qianfan",
  Guowang: "Guowang",
  Flock: "Planet Labs",
};

const TEXT_LIMIT = 1500;
const THUMBNAIL_WIDTH = 960;
/** Licences that let anyone reuse a picture as long as its author is named. */
const FREE_LICENCE = /^(public domain|pd\b|cc0|cc[ -]by([ -]sa)?[ -]\d)/i;

function parse<T>(text: string, host: string): T {
  try {
    return JSON.parse(text) as T;
  } catch {
    throw new SourceError("format", host);
  }
}

const lastPart = (url: string | undefined) =>
  url ? decodeURIComponent(url.slice(url.lastIndexOf("/") + 1)).replaceAll("_", " ") : null;

export function readItems(text: string): Item[] {
  type Cell = { value: string } | undefined;
  const data = parse<{ results?: { bindings?: Record<string, Cell>[] } }>(text, "query.wikidata.org");
  if (!data.results?.bindings) throw new SourceError("format", "query.wikidata.org");
  return data.results.bindings.flatMap((row) =>
    row.cospar
      ? [
          {
            cospar: row.cospar.value.trim().toUpperCase(),
            norad: Number(row.norad?.value) || null,
            image: lastPart(row.image?.value),
            en: lastPart(row.en?.value),
            fa: lastPart(row.fa?.value),
          },
        ]
      : [],
  );
}

/** The item about a satellite. A station and its first module share a launch number; the name decides. */
export function itemFor(subject: Subject, items: Item[]): Item | null {
  const score = (item: Item) =>
    (item.en && nameKey(item.en) === nameKey(subject.name) ? 8 : 0) +
    (item.norad !== null && item.norad === subject.noradId ? 4 : 0) +
    (item.fa ? 2 : 0) +
    (item.image ? 1 : 0);
  // A different catalogue number means another object of the same launch.
  const possible = items.filter((item) => item.norad === null || subject.noradId === null || item.norad === subject.noradId);
  return possible.sort((a, b) => score(b) - score(a))[0] ?? null;
}

/** Whole sentences up to the limit. */
export function shorten(text: string): string {
  const plain = text.replace(/\s*\n\s*/g, "\n").trim();
  if (plain.length <= TEXT_LIMIT) return plain;
  const cut = plain.slice(0, TEXT_LIMIT);
  const end = Math.max(cut.lastIndexOf(". "), cut.lastIndexOf(".\n"), cut.lastIndexOf("؟ "));
  return end > TEXT_LIMIT / 3 ? cut.slice(0, end + 1) : `${cut}…`;
}

/** Commons gives authors as HTML. */
export const plainText = (html: string) =>
  html
    .replace(/<[^>]*>/g, "")
    .replaceAll("&nbsp;", " ")
    .replaceAll("&quot;", '"')
    .replaceAll("&#039;", "'")
    .replaceAll("&lt;", "<")
    .replaceAll("&gt;", ">")
    .replaceAll("&amp;", "&")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 200);

type Page = {
  title: string;
  missing?: boolean;
  extract?: string;
  pageimage?: string;
  langlinks?: { title: string }[];
  imageinfo?: { thumburl?: string; descriptionurl: string; extmetadata?: Record<string, { value: string } | undefined> }[];
};

/** Asks a wiki about some titles in one request, and gives each title its page. */
async function readPages(
  fetcher: Fetcher,
  host: string,
  titles: string[],
  parameters: Record<string, string>,
): Promise<Map<string, Page>> {
  const search = new URLSearchParams({
    action: "query",
    format: "json",
    formatversion: "2",
    ...parameters,
    titles: titles.join("|"),
  });
  type Renamed = { from: string; to: string }[];
  const { query } = parse<{ query?: { pages?: Page[]; normalized?: Renamed; redirects?: Renamed } }>(
    await fetcher(`https://${host}/w/api.php?${search}`),
    host,
  );
  if (!query?.pages) throw new SourceError("format", host);
  const byTitle = new Map(query.pages.map((page) => [page.title, page]));
  const renamed = new Map([...(query.normalized ?? []), ...(query.redirects ?? [])].map(({ from, to }) => [from, to]));
  return new Map(
    titles.flatMap((title) => {
      let current = title;
      for (let step = 0; step < 3 && renamed.has(current); step++) current = renamed.get(current)!;
      const page = byTitle.get(current);
      return page && !page.missing ? [[title, page] as const] : [];
    }),
  );
}

const blank = (subject: string): Article => ({
  subject,
  titleEn: null,
  textEn: null,
  titleFa: null,
  textFa: null,
  photo: null,
  photoUrl: null,
  photoPage: null,
  photoCredit: null,
  photoLicence: null,
  photoLicenceUrl: null,
});

/**
 * Which articles and picture belong to each subject, from one answer of Wikidata. What was already read
 * stays. A title without a text, or a picture without an address, is still to be read by `fillArticles`.
 */
export function planArticles(items: Item[], subjects: Subject[], saved: Article[]): Article[] {
  const byCospar = Map.groupBy(items, (item) => item.cospar);
  const known = new Map(saved.map((row) => [row.subject, row]));
  return subjects.flatMap((subject): Article[] => {
    const before = known.get(subject.subject) ?? blank(subject.subject);
    if (subject.noradId === null) {
      const title = FLEET_ARTICLES[subject.name];
      if (!title) return [];
      return [before.titleEn === title ? before : { ...blank(subject.subject), titleEn: title }];
    }
    const item = subject.cosparId ? itemFor(subject, byCospar.get(subject.cosparId) ?? []) : null;
    if (!item) return [];
    const picture = {
      photo: before.photo,
      photoUrl: before.photoUrl,
      photoPage: before.photoPage,
      photoCredit: before.photoCredit,
      photoLicence: before.photoLicence,
      photoLicenceUrl: before.photoLicenceUrl,
    };
    return [
      {
        ...blank(subject.subject),
        titleEn: item.en,
        textEn: item.en === before.titleEn ? before.textEn : null,
        titleFa: item.fa,
        textFa: item.fa === before.titleFa ? before.textFa : null,
        photo: item.image,
        ...(item.image === before.photo && picture),
      },
    ];
  });
}

const INTRODUCTION = { prop: "extracts", exintro: "1", explaintext: "1", exlimit: "max", redirects: "1" };
const PICTURE = {
  prop: "imageinfo",
  iiprop: "url|extmetadata",
  iiurlwidth: String(THUMBNAIL_WIDTH),
  iiextmetadatafilter: "Artist|LicenseShortName|LicenseUrl",
};

/** Reads what `missing` lacks for the titles in `column`. Fleets have no Wikidata item, so their article names the rest. */
type Step = {
  host: string;
  column: "titleEn" | "titleFa" | "photo";
  missing: "textEn" | "textFa" | "photoUrl";
  fleets?: boolean;
  perRequest: number;
};
const STEPS: Step[] = [
  { host: "en.wikipedia.org", column: "titleEn", missing: "textEn", fleets: true, perRequest: 20 },
  { host: "en.wikipedia.org", column: "titleEn", missing: "textEn", fleets: false, perRequest: 20 },
  { host: "fa.wikipedia.org", column: "titleFa", missing: "textFa", perRequest: 10 },
  { host: "commons.wikimedia.org", column: "photo", missing: "photoUrl", perRequest: 25 },
];

/** What one answer says about a title. A title that leads nowhere is removed, so that it is not asked again. */
function found(step: Step, page: Page | undefined): Partial<Article> {
  if (step.column === "photo") {
    const picture = page?.imageinfo?.[0];
    const licence = plainText(picture?.extmetadata?.LicenseShortName?.value ?? "");
    if (!picture?.thumburl || !FREE_LICENCE.test(licence)) return { photo: null };
    return {
      photoUrl: picture.thumburl,
      photoPage: picture.descriptionurl,
      photoCredit: plainText(picture.extmetadata?.Artist?.value ?? "") || null,
      photoLicence: licence,
      photoLicenceUrl: picture.extmetadata?.LicenseUrl?.value || null,
    };
  }
  const text = page?.extract ? shorten(page.extract) : null;
  if (step.column === "titleFa") return text ? { textFa: text } : { titleFa: null };
  return {
    ...(text ? { textEn: text } : { titleEn: null }),
    ...(step.fleets && {
      titleFa: page?.langlinks?.[0]?.title ?? null,
      photo: page?.pageimage?.replaceAll("_", " ") ?? null,
    }),
  };
}

/** Reads some of the texts and picture credits that are still missing, and returns how many requests it made. */
export async function fillArticles(
  db: Db,
  fetcher: Fetcher,
  { requests, pauseMs }: { requests: number; pauseMs: number },
): Promise<number> {
  let made = 0;
  for (const step of STEPS) {
    const column = articles[step.column];
    const missing = articles[step.missing];
    while (made < requests) {
      const rows = await db
        .selectDistinct({ title: column })
        .from(articles)
        .where(
          and(
            isNotNull(column),
            isNull(missing),
            step.fleets === undefined ? undefined : (step.fleets ? like : notLike)(articles.subject, "fleet:%"),
          ),
        )
        .limit(step.perRequest);
      if (rows.length === 0) break;
      if (made > 0) await new Promise((resolve) => setTimeout(resolve, pauseMs));
      const titles = rows.map((row) => row.title!);
      const isPicture = step.column === "photo";
      const parameters = isPicture
        ? PICTURE
        : step.fleets
          ? { ...INTRODUCTION, prop: "extracts|pageimages|langlinks", piprop: "name", lllang: "fa", lllimit: "max" }
          : INTRODUCTION;
      const asked = (title: string) => (isPicture ? `File:${title}` : title);
      const pages = await readPages(fetcher, step.host, titles.map(asked), parameters);
      made++;
      const updates = titles.map((title) =>
        db
          .update(articles)
          .set(found(step, pages.get(asked(title))))
          .where(and(eq(column, title), isNull(missing))),
      );
      await db.batch(updates as [(typeof updates)[number], ...typeof updates]);
    }
  }
  return made;
}
