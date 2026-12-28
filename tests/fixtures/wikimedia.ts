import type { Subject } from "../../src/server/sync/wikimedia";

export const SUBJECTS: Subject[] = [
  { subject: "norad:20580", name: "Hubble Space Telescope", noradId: 20580, cosparId: "1990-037B" },
  { subject: "norad:25544", name: "International Space Station", noradId: 25544, cosparId: "1998-067A" },
  { subject: "norad:99", name: "Nobody", noradId: 99, cosparId: "2001-001A" },
  { subject: "fleet:Starlink", name: "Starlink", noradId: null, cosparId: null },
];

const cell = (value: string) => ({ value });
const wiki = (language: string, title: string) => cell(`https://${language}.wikipedia.org/wiki/${encodeURIComponent(title)}`);
const file = (name: string) => cell(`http://commons.wikimedia.org/wiki/Special:FilePath/${encodeURIComponent(name)}`);

const ITEMS = [
  { cospar: cell("1990-037B"), norad: cell("20580"), image: file("Hubble 01.jpg"), en: wiki("en", "Hubble_Space_Telescope"), fa: wiki("fa", "تلسکوپ_فضایی_هابل") },
  // The station and its first module share a launch number.
  { cospar: cell("1998-067A"), image: file("Zarya.jpg"), en: wiki("en", "Zarya_(ISS_module)") },
  { cospar: cell("1998-067A"), norad: cell("25544"), image: file("ISS.jpg"), en: wiki("en", "International_Space_Station") },
  { cospar: cell("1998-067A"), norad: cell("12345"), en: wiki("en", "Something_else") },
];

const EXTRACTS: Record<string, string> = {
  "Hubble Space Telescope": "Hubble is a telescope.\nIt orbits the Earth.",
  "International Space Station": "The station is large.",
  "تلسکوپ فضایی هابل": "هابل یک تلسکوپ فضایی است.",
  Starlink: "Starlink is a fleet.",
  استارلینک: "استارلینک مجموعه‌ای از ماهواره‌ها است.",
};
const LICENCES: Record<string, string> = { "File:Hubble 01.jpg": "Public domain", "File:ISS.jpg": "Fair use", "File:Starlink.jpg": "CC BY-SA 4.0" };

/** Answers like Wikidata, Wikipedia and Commons, in the real layouts but with invented content. */
export async function wikimediaFetcher(address: string): Promise<string> {
  const url = new URL(address);
  if (url.hostname === "query.wikidata.org") return JSON.stringify({ results: { bindings: ITEMS } });
  const titles = url.searchParams.get("titles")!.split("|");
  if (url.hostname === "commons.wikimedia.org") {
    return JSON.stringify({
      query: {
        pages: titles.map((title) => ({
          title,
          imageinfo: [
            {
              thumburl: `https://upload.wikimedia.org/${encodeURIComponent(title)}`,
              descriptionurl: `https://commons.wikimedia.org/wiki/${encodeURIComponent(title)}`,
              extmetadata: { LicenseShortName: { value: LICENCES[title] }, Artist: { value: '<a href="//x">NASA &amp; ESA</a>' } },
            },
          ],
        })),
      },
    });
  }
  const pages = titles.map((title) =>
    EXTRACTS[title]
      ? {
          title,
          extract: EXTRACTS[title],
          ...(title === "Starlink" && { pageimage: "Starlink.jpg", langlinks: [{ lang: "fa", title: "استارلینک" }] }),
        }
      : { title, missing: true },
  );
  return JSON.stringify({ query: { pages } });
}
