import { eq, isNotNull, sql } from "drizzle-orm";
import { expect, test } from "vitest";
import { articles, auditLog, photos, satellites, spacecraft, syncRuns } from "@/db/schema";
import { clearData } from "@/server/catalogue";
import { dumpDatabase } from "@/server/backup";
import { revertEntries } from "@/server/changes";
import { getContent, pictureType, saveContent, savePhoto } from "@/server/content";
import { catchUpSources, continueArticles, copyPhotos, dailySources, runScheduledSync, runSync, userAgent } from "@/server/sync/run";
import { SourceError } from "@/server/sync/source-error";
import { familyOf } from "@/server/sync/spacecraft";
import { contentFields } from "@/server/validation";
import { fillArticles, plainText, planArticles, readItems, shorten, WIKIDATA_URL, type Subject } from "@/server/sync/wikimedia";
import { gcatFiles } from "../fixtures/sources";
import { SUBJECTS, wikimediaFetcher } from "../fixtures/wikimedia";
import { setUpTestDb } from "./test-db";

const t = setUpTestDb();
const pace = { requests: 100, pauseMs: 0 };
const readItemsOf = async () => readItems(await wikimediaFetcher(WIKIDATA_URL));
/** The articles of some subjects after everything was read. */
async function readArticles(fetcher: typeof wikimediaFetcher, subjects: Subject[]) {
  await t.db.delete(articles);
  await t.db.insert(articles).values(planArticles(await readItemsOf(), subjects, []));
  await fillArticles(t.db, fetcher, pace);
  return t.db.select().from(articles);
}
const never = () => Promise.reject(new Error("must not fetch"));
const fleet = Array.from({ length: 100 }, (_, i) => ({
  norad: 90000 + i, name: `Starlink-${1000 + i}`, orbit: "LEO/I", launch: `${2019 + (i % 5)} May 24`,
}));
const rows = [
  ...fleet,
  { norad: 20580, name: "Hubble Space Telescope", orbit: "LEO/I", category: "AST" },
  { norad: 25544, name: "Zarya", orbit: "LLEO/I", category: "SS" },
  { norad: 50001, name: "Probe", orbit: "HCO", category: "PLAN" },
  { norad: 50002, name: "Filler 1", orbit: "MEO", category: "NAV" }, // shares its name with a geostationary one
];
const sync = (list = rows) => runSync(t.db, "u", "gcat", gcatFiles(list), never);
const craft = async (norad: number) => (await t.db.select().from(spacecraft).where(eq(spacecraft.noradId, norad)))[0]!;

test("other orbits are kept apart from the geostationary list, with large fleets as one entry", async () => {
  expect(await sync()).toMatchObject({ ok: true, counts: { created: 120, others: 5 } });
  expect(await t.db.$count(satellites)).toBe(120);
  expect(await craft(20580)).toMatchObject({ slug: "hubble-space-telescope", purpose: "science", operator: "Intelsat US", perigeeKm: 35776 });
  expect(await craft(25544)).toMatchObject({ name: "International Space Station", purpose: "crewed" });
  expect(await craft(50001)).toMatchObject({ purpose: "probe", perigeeKm: null, inclination: null });
  expect((await craft(50002)).slug).toBe("filler-1-50002");
  const [starlink] = await t.db.select().from(spacecraft).where(eq(spacecraft.slug, "starlink-fleet"));
  expect(starlink).toMatchObject({ noradId: null, members: 100, launchDate: "2019-05-24", lastLaunchDate: "2023-05-24" });
  expect(starlink!.inclinations).toHaveLength(1);
  expect(starlink!.inclinations![0]![1]).toBe(100);
});

test("the modules of a station are not satellites of their own", async () => {
  await sync([{ norad: 25544, name: "Zarya", orbit: "LLEO/I", category: "SS" }, { norad: 26400, name: "Zvezda", orbit: "LLEO/I", category: "SS" }]);
  expect((await t.db.select().from(spacecraft)).map((row) => row.name)).toEqual(["International Space Station"]);
});

test("a renamed satellite keeps its address, and one that is gone disappears", async () => {
  await sync();
  await sync([{ norad: 20580, name: "HST", orbit: "LEO/I", category: "AST" }]);
  expect(await t.db.select().from(spacecraft)).toMatchObject([{ slug: "hubble-space-telescope", name: "HST" }]);
});

test("names are grouped into fleets", () => {
  expect(["Starlink-1007", "Flock 4p-12", "Hubble Space Telescope", "Lemur-2-JOHN"].map(familyOf)).toEqual([
    "Starlink", "Flock", "Hubble Space Telescope", "Lemur",
  ]);
});

test("articles are found by launch number, and only free pictures are used", async () => {
  const found = new Map((await readArticles(wikimediaFetcher, SUBJECTS)).map((row) => [row.subject, row]));
  expect([...found.keys()].sort()).toEqual(["fleet:Starlink", "norad:20580", "norad:25544"]);
  expect(found.get("norad:20580")).toMatchObject({
    titleEn: "Hubble Space Telescope", textFa: "هابل یک تلسکوپ فضایی است.", photo: "Hubble 01.jpg",
    photoCredit: "NASA & ESA", photoLicence: "Public domain", photoLicenceUrl: null,
  });
  expect(found.get("norad:25544")).toMatchObject({ titleEn: "International Space Station", textFa: null, photo: null });
  expect(found.get("fleet:Starlink")).toMatchObject({ titleFa: "استارلینک", photo: "Starlink.jpg", photoLicence: "CC BY-SA 4.0" });
});

test("only free licences pass, and long texts end with a sentence", async () => {
  const withLicence = async (licence: string) => {
    const fetcher = async (url: string) => (await wikimediaFetcher(url)).replace('"Public domain"', JSON.stringify(licence));
    return (await readArticles(fetcher, SUBJECTS.slice(0, 1)))[0]!.photo !== null;
  };
  for (const licence of ["CC0", "CC BY 2.0", "CC BY-SA 3.0 igo"]) expect(await withLicence(licence), licence).toBe(true);
  for (const licence of ["CC BY-NC 2.0", "CC BY-ND 4.0", "Copyrighted free use", ""]) expect(await withLicence(licence), licence).toBe(false);
  expect(shorten("A sentence. ".repeat(300))).toMatch(/^A.{1000,1498}sentence\.$/);
  expect(plainText("<b>A</b>&nbsp;&lt;b&gt;")).toBe("A <b>");
});

test("texts are saved at once and pictures are copied afterwards, each only once", async () => {
  await sync();
  expect(await runSync(t.db, "u", "wikimedia", undefined, wikimediaFetcher)).toMatchObject({ ok: true, counts: { articles: 1 } });
  await continueArticles(t.db, wikimediaFetcher, pace);
  await t.db.update(articles).set({ photo: "a?b.jpg", photoUrl: "https://upload.wikimedia.org/a.jpg" });
  const asked: string[] = [];
  const picture = async (url: string) => (asked.push(url), { type: "image/jpeg", data: new Uint8Array([255, 216, 0]) });
  expect(await copyPhotos(t.db, picture, 0)).toBe(1);
  expect(await copyPhotos(t.db, picture, 0)).toBe(0);
  expect(asked).toHaveLength(1);
  expect([...(await t.db.select().from(photos))[0]!.data!]).toEqual([255, 216, 0]);
  await clearData(t.db, "u");
  expect([await t.db.$count(spacecraft), await t.db.$count(articles), await t.db.$count(photos)]).toEqual([0, 0, 0]);
});

test("a file that is not a picture, or comes from elsewhere, is never served or asked for again", async () => {
  const row = { subject: "norad:1", photo: "x.svg", photoUrl: "https://upload.wikimedia.org/x.svg" };
  await t.db.insert(articles).values([row, { subject: "norad:2", photo: "y.jpg", photoUrl: "https://example.com/y.jpg" }]);
  let asked = 0;
  const picture = async () => (asked++, { type: "image/svg+xml", data: new Uint8Array([1]) });
  expect(await copyPhotos(t.db, picture, 0)).toBe(0);
  expect(await copyPhotos(t.db, picture, 0)).toBe(0);
  expect(asked).toBe(1);
  expect((await t.db.select().from(photos)).map((photo) => photo.type)).toEqual([null, null]);
});

test("a picture that Commons serves scaled down, from another host, is copied too", async () => {
  await t.db.insert(articles).values({
    subject: "norad:1",
    photo: "Navstar-2F.jpg",
    photoUrl: "https://thumb.wikimedia.org/wikipedia/commons/thumb/f/f4/Navstar-2F.jpg/960px-Navstar-2F.jpg?utm_content=thumbnail",
  });
  expect(await copyPhotos(t.db, async () => ({ type: "image/jpeg", data: new Uint8Array([255, 216]) }), 0)).toBe(1);
});

test("reading goes on where a refusal stopped it, and a new look-up keeps what was read", async () => {
  await t.db.insert(articles).values(planArticles(await readItemsOf(), SUBJECTS, []));
  const asked: string[] = [];
  const refusing = (after: number) => async (url: string) => {
    asked.push(url);
    if (asked.length > after) throw new SourceError("http", "429 en.wikipedia.org");
    return wikimediaFetcher(url);
  };
  await continueArticles(t.db, refusing(2), pace);
  expect(asked).toHaveLength(3); // stopped at once
  expect(await t.db.$count(articles, isNotNull(articles.textEn))).toBe(3);
  expect(await t.db.$count(articles, isNotNull(articles.textFa))).toBe(0);
  expect(await fillArticles(t.db, wikimediaFetcher, { requests: 1, pauseMs: 0 })).toBe(1);
  await continueArticles(t.db, wikimediaFetcher, pace);
  const complete = await t.db.select().from(articles);
  expect(complete.filter((row) => row.photoUrl)).toHaveLength(2);
  expect(await fillArticles(t.db, never, pace)).toBe(0); // nothing is asked twice
  const hubble = SUBJECTS.slice(0, 1);
  expect(planArticles(await readItemsOf(), hubble, complete)).toEqual(complete.filter((row) => row.subject === "norad:20580"));
});

test("articles wait for the list of satellites, and a failure is tried again every hour for a while", async () => {
  expect(await catchUpSources(t.db)).not.toContain("wikimedia");
  await sync();
  expect(await catchUpSources(t.db)).toContain("wikimedia");
  const anHourLater = () =>
    t.db.update(syncRuns).set({ startedAt: sql`${syncRuns.startedAt} - ${61 * 60_000}` }).where(eq(syncRuns.source, "wikimedia"));
  for (let failures = 1; failures <= 8; failures++) {
    expect(await runScheduledSync(t.db, "wikimedia", never)).toMatchObject({ ok: false });
    expect(await catchUpSources(t.db)).not.toContain("wikimedia");
    await anHourLater();
    expect((await catchUpSources(t.db)).includes("wikimedia")).toBe(failures < 8);
  }
  expect(await runScheduledSync(t.db, "wikimedia", never)).toBeNull();
  expect(await dailySources(t.db)).toContain("wikimedia");
});

test("an admin's text, picture and model survive updates and clearing, and can be undone", async () => {
  await sync();
  const slug = "hubble-space-telescope";
  const jpeg = new Uint8Array([255, 216, 255, 0]);
  const photo = (await savePhoto(t.db, jpeg))!;
  const fields = contentFields.parse({ textFa: "متن من", model: "telescope", photoCredit: "Me", photoLicence: "CC0" });
  expect(await saveContent(t.db, "u", slug, fields, photo)).toBe("saved");
  expect(await saveContent(t.db, "u", slug, fields)).toBe("unchanged");
  await sync();
  await runSync(t.db, "u", "wikimedia", undefined, wikimediaFetcher);
  const saved = await getContent(t.db, slug);
  expect(saved).toMatchObject({ textFa: "متن من", model: "telescope", photo, hidePhoto: false });
  expect((await Array.fromAsync(dumpDatabase(t.db))).join("")).toContain("X'ffd8ff00'");

  await clearData(t.db, "u");
  expect(await getContent(t.db, slug)).toBeNull();
  await revertEntries(t.db, "u", eq(auditLog.action, "clear"));
  expect(await getContent(t.db, slug)).toEqual(saved);
  expect(await t.db.$count(photos, eq(photos.name, photo))).toBe(1);

  expect(await saveContent(t.db, "u", slug, contentFields.parse({}), null)).toBe("saved");
  expect(await getContent(t.db, slug)).toBeNull(); // nothing of the admin's is left
});

test("an upload is judged by its bytes and its size", async () => {
  const bytes = (text: string) => Uint8Array.from(text, (char) => char.charCodeAt(0));
  expect(pictureType(bytes("\x89PNG\r\n\x1a\n..."))).toBe("image/png");
  expect(pictureType(bytes("RIFF1234WEBPVP8 "))).toBe("image/webp");
  expect(pictureType(bytes("<svg onload=alert(1)>"))).toBeNull();
  expect(pictureType(new Uint8Array())).toBeNull();
  const large = new Uint8Array(1_500_001);
  large.set([255, 216, 255]);
  expect(await savePhoto(t.db, large)).toBeNull();
});

test("only Wikimedia is told where the site's code is", () => {
  for (const host of ["fa.wikipedia.org", "upload.wikimedia.org", "query.wikidata.org"]) {
    expect(userAgent(`https://${host}/x`)).toContain("github.com");
  }
  for (const host of ["planet4589.org", "celestrak.org", "wikipedia.org.example.com"]) {
    expect(userAgent(`https://${host}/x`)).not.toContain("github.com");
  }
});
