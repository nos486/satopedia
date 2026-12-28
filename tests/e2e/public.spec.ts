import { expect, test, type Page } from "@playwright/test";
import { packSpacecraft, type SpacecraftSummary } from "../../src/lib/spacecraft";

const satellite = (slug: string, nameEn: string, orbitalPosition: number, more = {}) => ({
  slug,
  nameEn,
  nameFa: null,
  operator: "Tester",
  orbitalPosition,
  launchDate: null,
  bands: [],
  status: "active",
  polSkewOffsetDeg: null,
  purpose: "communications",
  kinds: ["telecom"],
  layer: "geostationary",
  group: null,
  ...more,
});

/** Gives the interactive pages a list of their own, whatever the database holds. */
async function useSatellites(page: Page) {
  await page.route("/api/satellites", (route) =>
    route.fulfill({
      json: [
        satellite("west-sat", "West Sat", -100),
        satellite("south-sat", "South Sat", 42),
        satellite("rain-sat", "Rain Sat", 60, { purpose: "weather", kinds: ["weather"] }),
      ],
    }),
  );
  await page.route("/api/spacecraft", (route) =>
    route.fulfill({
      json: [
        spacecraft({ slug: "test-fleet", name: "Test Fleet", members: 5000, kinds: ["telecom", "internet"], layer: "lowest", perigeeKm: 540, apogeeKm: 550, inclinations: [[53, 5000]] }),
        spacecraft({ slug: "lone-gps", name: "Lone GPS", kinds: ["navigation"], layer: "medium", perigeeKm: 20150, apogeeKm: 20210, inclination: 55 }),
      ],
    }),
  );
  await page.route("/api/satellites/*", (route) => {
    const slug = route.request().url().split("/").pop()!;
    return route.fulfill({ json: details(slug) });
  });
}

const spacecraft = (more: Partial<SpacecraftSummary> & Pick<SpacecraftSummary, "slug" | "name">) =>
  packSpacecraft({
    nameFa: null, members: null, operator: "Tester", kinds: [], layer: null, group: null,
    perigeeKm: null, apogeeKm: null, inclination: null, inclinations: null, ...more,
  });

const details = (slug: string) => ({
  ...satellite(slug, slug.replace(/-/g, " ").replace(/\b./g, (letter) => letter.toUpperCase()), 42),
  orbitalPosition: { "west-sat": -100, "south-sat": 42, "rain-sat": 60 }[slug] ?? null,
  members: slug === "test-fleet" ? 5000 : null,
  country: null, manufacturer: "Maker", launchMassKg: null, noradId: null, cosparId: null, verifiedAt: null, note: null,
  sourceName: "Test", sourceUrl: null, lastLaunchDate: null, perigeeKm: null, apogeeKm: null, inclination: null, inclinations: null,
  confidence: "official", trust: { service: "guess", position: "published", orbit: null }, service: null, measured: null, descriptionEn: "About it.", descriptionFa: null, articleEn: null, articleFa: null,
  photo: null, model: null, coverage: [],
});

const source = (id: string, positions: number[], more = {}) => ({
  id,
  positions,
  areaEn: `Area of ${id}`,
  areaFa: null,
  countries: [],
  regions: [],
  tvChannels: null,
  networks: [],
  platforms: [],
  sourceName: `Source of ${id}`,
  sourceUrl: "https://example.com/",
  asOf: null,
  ...more,
});

/** Opens the suggestions for Tehran, from these sources only. */
async function suggestForTehran(page: Page, sources: ReturnType<typeof source>[]) {
  await page.route("/api/coverage", (route) => route.fulfill({ json: sources }));
  await page.goto("/en");
  await chooseCity(page, "Tehran");
  await openFinder(page);
  await finder(page).getByRole("button", { name: "For my city" }).click();
  return finder(page).getByRole("region", { name: "Suggestions for Tehran" });
}

async function chooseCity(page: Page, query: string) {
  const field = page.getByRole("combobox", { name: "Your city" });
  await field.click();
  await field.fill(query);
  await expect(page.getByRole("option").first()).toBeVisible();
  await field.press("Enter");
}

test.use({ contextOptions: { reducedMotion: "reduce" } });

const finder = (page: Page) => page.getByRole("region", { name: "Filters and list" });
const file = (page: Page) => page.getByRole("region", { name: "About the satellite" });
const openFinder = (page: Page) => page.getByRole("button", { name: "Filters and list" }).click();
const list = (page: Page) => finder(page).getByRole("list", { name: "List of satellites" });

test("the scene filters by kind, layer, horizon and name, and keeps the city in the browser", async ({ page }) => {
  const requests: string[] = [];
  page.on("request", (request) => requests.push(request.url() + (request.postData() ?? "")));
  await useSatellites(page);
  await page.goto("/en");
  await chooseCity(page, "Tehran");
  await openFinder(page);
  for (const name of ["South Sat", "West Sat", "Rain Sat", "Test Fleet", "Lone GPS"]) await expect(list(page)).toContainText(name);
  const lowest = finder(page).getByRole("radio", { name: /^Lowest layer/ });
  await expect(finder(page).locator("label").filter({ hasText: "Lowest layer" })).toContainText("5,000");

  await finder(page).getByRole("radio", { name: "Weather" }).check({ force: true });
  await expect(list(page).getByRole("button")).toHaveText([/Rain Sat/]);
  await expect(page).toHaveURL("/en?kind=weather");
  await finder(page).getByRole("radio", { name: "Navigation", exact: true }).check({ force: true });
  await expect(list(page).getByRole("button")).toHaveText([/Lone GPS/]);
  await finder(page).getByRole("radio", { name: "All kinds" }).check({ force: true });
  await lowest.check({ force: true });
  await expect(list(page).getByRole("button")).toHaveText([/Test Fleet/]);
  await expect(page).toHaveURL("/en?layer=lowest");
  await finder(page).getByRole("button", { name: "Clear the filters" }).click();
  await finder(page).getByLabel(/Only those above my horizon/).check();
  await expect(list(page)).not.toContainText("West Sat");
  await finder(page).getByRole("searchbox").fill("rain");
  await expect(list(page).getByRole("button")).toHaveText([/Rain Sat/]);

  await page.reload();
  await expect(page.getByRole("combobox", { name: "Your city" })).toHaveValue("Tehran");
  expect(requests.filter((request) => /tehran|35\.6|51\.3/i.test(request))).toEqual([]);
});

test("GPS alone can be chosen, and one of its satellites followed", async ({ page }) => {
  await useSatellites(page);
  await page.route("/api/spacecraft", (route) =>
    route.fulfill({
      json: [
        spacecraft({ slug: "gps-iir-2", name: "GPS IIR-2", kinds: ["navigation"], layer: "medium", group: "gps", perigeeKm: 20150, apogeeKm: 20210, inclination: 55 }),
        spacecraft({ slug: "galileosat-5", name: "GalileoSat-5", kinds: ["navigation"], layer: "medium", group: "galileo", perigeeKm: 23200, apogeeKm: 23230, inclination: 56 }),
        spacecraft({ slug: "geely-1", name: "Geely 1", kinds: ["navigation"], layer: "lowest", perigeeKm: 595, apogeeKm: 600, inclination: 50 }),
      ],
    }),
  );
  // Around the Earth in twelve hours, so that some are above any city.
  const gps = Array.from({ length: 24 }, (_, i) => ({
    prn: i + 1, at: Date.now(), weekSeconds: 0, eccentricity: 0.005, inclination: 0.96, nodeRate: -8e-9, rootOfAxis: 5153.6, node: (i % 6) * 1.047, perigee: 0, anomaly: i * 1.27,
  }));
  const pages = Object.fromEntries(gps.map(({ prn }) => [-prn, { slug: null, purpose: "navigation", kinds: ["navigation"], layer: "medium", group: "gps" }]));
  await page.route("/api/sky", (route) => route.fulfill({ json: { station: null, others: [], faint: [], gps, pages } }));
  await page.route("/api/sky/fleets", (route) => route.fulfill({ json: [] }));
  await page.goto("/en?kind=navigation&layer=lowest");
  await chooseCity(page, "Tehran");
  await page.getByRole("button", { name: /^Navigation/ }).click();
  await expect(list(page).getByRole("button")).toHaveText([/Geely 1/]);
  await finder(page).getByRole("radio", { name: /^GPS/ }).check({ force: true });
  await expect(page).toHaveURL("/en?kind=navigation&group=gps");
  await expect(list(page).getByRole("button")).toHaveText([/GPS IIR-2/]);
  await expect(finder(page).getByRole("radio", { name: /^(Lowest layer|Geostationary)/ })).toHaveCount(0);

  const overhead = finder(page).getByRole("region", { name: "Above me now" });
  await expect(overhead).toContainText(/\d+ of them are above the horizon of Tehran/);
  await overhead.getByRole("button", { name: /GPS PRN/ }).first().click();
  await expect(page).toHaveURL(/\/en\?kind=navigation&group=gps&n=-\d+$/);
  await expect(file(page).getByRole("heading", { name: /GPS PRN/ })).toBeVisible();
  await expect(file(page)).toContainText("It is above the horizon of Tehran now");
  await expect(file(page)).toContainText(/Speed3\.\d km\/s/);
  // It flies on while it is open.
  const point = file(page).locator("dd").last();
  const before = await point.textContent();
  await expect(point).not.toHaveText(before!, { timeout: 60_000 });

  // The same choice from the roof: what a phone hears, one after the other.
  await file(page).getByRole("button", { name: "Close", exact: true }).click();
  await page.getByRole("button", { name: "Through my eyes" }).click();
  await page.getByRole("button", { name: "See them one by one" }).click({ timeout: 20_000 });
  const sky = page.getByRole("region", { name: "The sky through your eyes" });
  await expect(sky).toContainText("Its signal comes from");
  const first = await sky.getByText(/^GPS PRN \d+$/).first().textContent();
  await sky.getByRole("button", { name: "Next" }).click();
  await expect(sky.getByText(first!, { exact: true })).toHaveCount(0);
});

test("an address with a filter opens the scene with it", async ({ page }) => {
  await useSatellites(page);
  await page.goto("/en/satellites?kind=internet&layer=lowest");
  await expect(list(page).getByRole("button")).toHaveText([/Test Fleet/]);
  await page.goto("/en/satellites/all");
  await expect(page).toHaveURL("/en/satellites");
  await page.goto("/en/models");
  await expect(page).toHaveURL("/en");
});

test("everything about a satellite opens beside the scene, at an address of its own", async ({ page }) => {
  await useSatellites(page);
  await page.goto("/en");
  await openFinder(page);
  await list(page).getByRole("button", { name: /South Sat/ }).click();
  await expect(page).toHaveURL("/en/satellites/south-sat");
  await expect(file(page).getByRole("heading", { name: "South Sat" })).toBeVisible();
  await expect(file(page)).toContainText("Maker");
  await chooseCity(page, "Tehran");
  await expect(file(page)).toContainText("47.");
  await file(page).getByRole("button", { name: "Close", exact: true }).click();
  await expect(page).toHaveURL("/en");
  await expect(file(page)).toHaveCount(0);
  await list(page).getByRole("button", { name: /Test Fleet/ }).click();
  await expect(file(page)).toContainText("5,000 satellites");
});

test("the menu leads to the pages to read, and changes the language of what is open", async ({ page }) => {
  await useSatellites(page);
  await page.goto("/en?kind=weather");
  await page.getByRole("button", { name: "Menu" }).click();
  await page.getByRole("link", { name: "فارسی" }).click();
  await expect(page).toHaveURL("/fa?kind=weather");
  await expect(page.getByRole("button", { name: "هواشناسی" })).toBeVisible();
});

test("a city gets suggestions from sources that name its country or region", async ({ page }) => {
  const requests: string[] = [];
  page.on("request", (request) => requests.push(request.url() + (request.postData() ?? "")));
  await useSatellites(page);
  const suggestions = await suggestForTehran(page, [
    source("region", [42], { regions: ["middle-east"], tvChannels: 900 }),
    source("named", [13], { countries: ["IR"], networks: [{ name: "Test Network", country: "IR", sourceUrl: null }] }),
    source("elsewhere", [19.2], { countries: ["DE"], tvChannels: 999 }),
    source("below", [-100], { countries: ["IR"] }),
  ]);
  await expect(suggestions.getByRole("heading", { level: 3 })).toHaveText(["13°E", "42°E"]);
  await expect(suggestions).toContainText("The source names Iran among the countries it serves.");
  await expect(suggestions).toContainText("Test Network");
  await expect(suggestions).toContainText("The source names the region (the Middle East), not Iran itself.");
  expect(requests.filter((request) => /tehran|35\.6|51\.3|=IR/i.test(request))).toEqual([]);

  // No satellite is listed at 13°E, so there are no details to open.
  await suggestions.getByRole("button", { name: /Choose.*13°E/ }).click();
  await expect(page).toHaveURL("/en");
  await suggestions.getByRole("button", { name: /Choose.*42°E/ }).click();
  await expect(page).toHaveURL("/en/satellites/south-sat");
  await expect(file(page).getByRole("heading", { name: "South Sat" })).toBeVisible();
});

test("a city that no source names gets no guess", async ({ page }) => {
  await useSatellites(page);
  const suggestions = await suggestForTehran(page, [source("elsewhere", [42], { countries: ["DE"] })]);
  await expect(suggestions).toContainText("None of our sources names a satellite for Iran or its region.");
  await expect(suggestions.getByRole("heading", { level: 3 })).toHaveCount(0);
});

test("a link to a satellite opens it, and one below the horizon says so", async ({ page }) => {
  await useSatellites(page);
  await page.goto("/en?sat=west-sat");
  await expect(file(page).getByRole("heading", { name: "West Sat" })).toBeInViewport();
  await chooseCity(page, "Tehran");
  await expect(page.locator("canvas")).toBeVisible();
  await expect(file(page)).toContainText("below the horizon");
});

test("the view through my own eyes needs a city, and leads back up", async ({ page }) => {
  await useSatellites(page);
  await page.goto("/en");
  await page.getByRole("button", { name: "Through my eyes" }).click();
  await expect(page.getByText("Choose your city first")).toBeVisible();
  await chooseCity(page, "Tehran");
  await page.getByRole("button", { name: "Through my eyes" }).click();
  await expect(page).toHaveURL("/en/sky");
  await expect(page.getByRole("button", { name: "Only my eyes" })).toBeVisible({ timeout: 20_000 });
  await page.getByRole("button", { name: "Back up" }).click();
  await expect(page).toHaveURL("/en");
  await expect(page.getByRole("button", { name: "Only my eyes" })).toHaveCount(0);
});

test("without WebGL the filters, the list and the details are still there", async ({ page }) => {
  await page.addInitScript(() => {
    HTMLCanvasElement.prototype.getContext = () => null;
  });
  await useSatellites(page);
  await page.goto("/en");
  await openFinder(page);
  await list(page).getByRole("button", { name: /South Sat/ }).click();
  await expect(file(page)).toContainText("Maker");
  await expect(page.locator("canvas")).toHaveCount(0);
});

test("the LNB page works out the cable frequency", async ({ page }) => {
  await page.goto("/en/lab/polarization");
  await page.getByLabel("Satellite frequency (MHz)").fill("11700");
  await expect(page.locator("dl")).toContainText("1100 MHz");
  await expect(page.locator("dl")).toContainText("On (high band)");
  await page.getByLabel("Satellite frequency (MHz)").fill("9000");
  await expect(page.getByText("This frequency is outside")).toBeVisible();
});

test("turning the LNB trades the wanted signal for the opposite one", async ({ page }) => {
  await page.goto("/en/lab/polarization");
  const wanted = page.getByRole("meter", { name: "Wanted signal" });
  const error = page.getByRole("slider", { name: "LNB rotation error" });
  await expect(wanted).toHaveAttribute("aria-valuenow", "100");
  await error.fill("60");
  await expect(wanted).toHaveAttribute("aria-valuenow", "25");
  await expect(page.getByRole("meter", { name: "Interference" })).toHaveAttribute("aria-valuenow", "75");
});

test("unknown satellites and lessons give the 404 page", async ({ page }) => {
  for (const path of ["/en/satellites/no-such-satellite", "/en/learn/no-such-lesson"]) {
    expect((await page.goto(path))?.status(), path).toBe(404);
    await expect(page.locator("h1")).toHaveText("Page not found");
  }
});

test.describe("the film", () => {
  test.use({ contextOptions: { reducedMotion: "no-preference" } });

  test("starts on the roofs of the city and can be skipped and paused", async ({ page }) => {
    await useSatellites(page);
    await page.goto("/en");
    await expect(page.locator("canvas")).toBeVisible({ timeout: 20_000 });
    await chooseCity(page, "Tehran");
    await page.getByRole("button", { name: "See it from above" }).click();
    await expect(page.getByRole("button", { name: "Through my eyes" })).toBeVisible();
    await page.getByRole("button", { name: "Pause" }).click();
    await expect(page.getByRole("button", { name: "Play" })).toBeVisible();
  });
});

test("the ground gets sharper where the visitor zooms in, and names who made the pictures", async ({ page }) => {
  test.slow();
  // One pixel stands for every picture, and there are no heights.
  const pixel = Buffer.from("R0lGODlhAQABAIAAAAAAAP///ywAAAAAAQABAAACAUwAOw==", "base64");
  const levels: number[] = [];
  await page.route("https://tiles.maps.eox.at/**", (route) => {
    levels.push(Number(/\/g\/(\d+)\//.exec(route.request().url())![1]));
    return route.fulfill({ body: pixel, contentType: "image/gif", headers: { "access-control-allow-origin": "*" } });
  });
  await page.route("https://s3.amazonaws.com/**", (route) => route.abort());
  await useSatellites(page);
  await page.goto("/en");
  await expect(page.locator("canvas")).toBeVisible({ timeout: 20_000 });
  const maker = page.getByRole("link", { name: /Sentinel-2 cloudless by EOX/ });
  const zoomIn = page.getByRole("button", { name: "Zoom in" });
  await expect(zoomIn).toBeVisible();
  expect(levels).toEqual([]);
  await chooseCity(page, "Tehran");
  await expect.poll(() => Math.max(0, ...levels)).toBe(7);
  await expect(maker).toBeHidden();

  for (let i = 0; i < 18; i++) await zoomIn.click();
  await expect(maker).toBeVisible({ timeout: 20_000 });
  // Sharper than what is fetched around a city by itself. How deep it gets in this time depends on the machine.
  await expect.poll(() => Math.max(...levels), { timeout: 20_000 }).toBeGreaterThan(7);
});
