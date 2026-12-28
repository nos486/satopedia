import type { articles } from "@/db/schema";
import { nameKey } from "./identity";
import type { Fetcher } from "./run";
import { SourceError } from "./source-error";

export type Article = typeof articles.$inferSelect;
/** Something that may have an article: a satellite, or a fleet by its name. */
export type Subject = { subject: string; name: string; noradId: number | null; cosparId: string | null };

type Item = { cospar: string; norad: number | null; image: string | null; en: string | null; fa: string | null };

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
  Flock: "Planet Labs",
  Lemur: "Spire Global",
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

/** Asks a wiki about many titles, a few at a time, and gives each title its page. */
async function readPages(
  fetcher: Fetcher,
  host: string,
  titles: string[],
  perRequest: number,
  parameters: Record<string, string>,
): Promise<Map<string, Page>> {
  const pages = new Map<string, Page>();
  for (let i = 0; i < titles.length; i += perRequest) {
    const asked = titles.slice(i, i + perRequest);
    const search = new URLSearchParams({
      action: "query",
      format: "json",
      formatversion: "2",
      ...parameters,
      titles: asked.join("|"),
    });
    type Renamed = { from: string; to: string }[];
    const { query } = parse<{ query?: { pages?: Page[]; normalized?: Renamed; redirects?: Renamed } }>(
      await fetcher(`https://${host}/w/api.php?${search}`),
      host,
    );
    if (!query?.pages) throw new SourceError("format", host);
    const found = new Map(query.pages.map((page) => [page.title, page]));
    const renamed = new Map([...(query.normalized ?? []), ...(query.redirects ?? [])].map(({ from, to }) => [from, to]));
    for (const title of asked) {
      let current = title;
      for (let step = 0; step < 3 && renamed.has(current); step++) current = renamed.get(current)!;
      const page = found.get(current);
      if (page && !page.missing) pages.set(title, page);
    }
  }
  return pages;
}

const unique = (values: (string | null | undefined)[]) => [...new Set(values.filter((value) => value != null))];

/** The introduction of each subject's Wikipedia articles, and its picture when the licence allows reuse. */
export async function readArticles(fetcher: Fetcher, subjects: Subject[]): Promise<{ articles: Article[]; read: number }> {
  const items = readItems(await fetcher(WIKIDATA_URL));
  if (items.length === 0) throw new SourceError("tooFew", "0");
  const byCospar = Map.groupBy(items, (item) => item.cospar);

  type Wanted = { subject: Subject; item: Pick<Item, "en" | "fa" | "image"> };
  const wanted = subjects.flatMap((subject): Wanted[] => {
    const fleet = subject.noradId === null ? FLEET_ARTICLES[subject.name] : undefined;
    if (fleet) return [{ subject, item: { en: fleet, fa: null, image: null } }];
    const item = subject.cosparId ? itemFor(subject, byCospar.get(subject.cosparId) ?? []) : null;
    return item ? [{ subject, item }] : [];
  });

  const introduction = { prop: "extracts", exintro: "1", explaintext: "1", exlimit: "max", redirects: "1" };
  const isFleet = (subject: Subject) => subject.noradId === null;
  const single = wanted.filter(({ subject }) => !isFleet(subject));
  const english = await readPages(fetcher, "en.wikipedia.org", unique(single.map(({ item }) => item.en)), 20, introduction);
  const fleets = await readPages(
    fetcher,
    "en.wikipedia.org",
    unique(wanted.filter(({ subject }) => isFleet(subject)).map(({ item }) => item.en)),
    20,
    { ...introduction, prop: "extracts|pageimages|langlinks", piprop: "name", lllang: "fa", lllimit: "max" },
  );
  for (const [title, page] of fleets) english.set(title, page);
  const completed = wanted.map(({ subject, item }) => {
    const page = isFleet(subject) && item.en ? fleets.get(item.en) : undefined;
    return {
      subject,
      en: item.en,
      fa: item.fa ?? page?.langlinks?.[0]?.title ?? null,
      image: item.image ?? page?.pageimage?.replaceAll("_", " ") ?? null,
    };
  });
  const persian = await readPages(fetcher, "fa.wikipedia.org", unique(completed.map(({ fa }) => fa)), 10, introduction);
  const pictures = await readPages(
    fetcher,
    "commons.wikimedia.org",
    unique(completed.map(({ image }) => image && `File:${image}`)),
    25,
    {
      prop: "imageinfo",
      iiprop: "url|extmetadata",
      iiurlwidth: String(THUMBNAIL_WIDTH),
      iiextmetadatafilter: "Artist|LicenseShortName|LicenseUrl",
    },
  );

  const articles = completed.flatMap(({ subject, en, fa, image }): Article[] => {
    const page = en ? english.get(en) : undefined;
    const faPage = fa ? persian.get(fa) : undefined;
    const picture = image ? pictures.get(`File:${image}`)?.imageinfo?.[0] : undefined;
    const licence = plainText(picture?.extmetadata?.LicenseShortName?.value ?? "");
    const usable = picture?.thumburl && FREE_LICENCE.test(licence) ? picture : undefined;
    const article: Article = {
      subject: subject.subject,
      titleEn: page?.extract ? page.title : null,
      textEn: page?.extract ? shorten(page.extract) : null,
      titleFa: faPage?.extract ? faPage.title : null,
      textFa: faPage?.extract ? shorten(faPage.extract) : null,
      photo: usable ? image : null,
      photoUrl: usable?.thumburl ?? null,
      photoPage: usable?.descriptionurl ?? null,
      photoCredit: usable ? plainText(usable.extmetadata?.Artist?.value ?? "") || null : null,
      photoLicence: usable ? licence : null,
      photoLicenceUrl: usable?.extmetadata?.LicenseUrl?.value || null,
    };
    return article.textEn || article.textFa || article.photo ? [article] : [];
  });
  return { articles, read: items.length };
}
