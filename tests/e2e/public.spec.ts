import { expect, test, type Page } from "@playwright/test";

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
}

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
  await scene(page).getByRole("button", { name: "Satellites", exact: true }).click();
  await panel(page).getByRole("button", { name: "For my city" }).click();
  return panel(page).getByRole("region", { name: "Suggestions for Tehran" });
}

async function chooseCity(page: Page, query: string) {
  const field = page.getByRole("combobox", { name: "Your city" });
  await field.click();
  await field.fill(query);
  await expect(page.getByRole("option").first()).toBeVisible();
  await field.press("Enter");
}

test.use({ contextOptions: { reducedMotion: "reduce" } });

const scene = (page: Page) => page.getByRole("region", { name: "From a rooftop to the satellites" });
const panel = (page: Page) => page.getByRole("region", { name: "City and satellites" });

test("the home page lists what is above the city, and keeps the city in the browser", async ({ page }) => {
  const requests: string[] = [];
  page.on("request", (request) => requests.push(request.url() + (request.postData() ?? "")));
  await useSatellites(page);
  await page.goto("/en");
  await chooseCity(page, "Tehran");
  await scene(page).getByRole("button", { name: "See the satellites" }).click();
  await panel(page).getByRole("button", { name: "All satellites" }).click();
  const list = panel(page).getByRole("list", { name: "Satellites" });
  await expect(list).toContainText("South Sat");
  await expect(list).not.toContainText("West Sat");
  await expect(list).not.toContainText("Rain Sat");
  await page.getByLabel("Other kinds of satellites too").check();
  await expect(list).toContainText("Rain Sat");
  await page.getByLabel("Only satellites above the horizon").uncheck();
  await expect(list).toContainText("West Sat");
  await panel(page).getByRole("searchbox").fill("rain");
  await expect(list).not.toContainText("South Sat");

  await page.reload();
  await expect(page.getByRole("combobox", { name: "Your city" })).toHaveValue("Tehran");
  expect(requests.filter((request) => /tehran|35\.6|51\.3/i.test(request))).toEqual([]);
});

test("the details of a satellite open beside the scene, and lead back to the list", async ({ page }) => {
  await useSatellites(page);
  await page.route("/api/satellites/south-sat", (route) =>
    route.fulfill({
      json: { country: null, manufacturer: "Maker", descriptionEn: "About it.", descriptionFa: null, coverage: [] },
    }),
  );
  await page.goto("/en");
  await scene(page).getByRole("button", { name: "Satellites", exact: true }).click();
  await panel(page).getByRole("button", { name: "South Sat" }).click();
  await expect(page).toHaveURL("/en?sat=south-sat");
  await expect(panel(page).getByRole("heading", { name: "South Sat" })).toBeVisible();
  await expect(panel(page)).toContainText("Maker");
  await expect(panel(page).getByRole("link", { name: "Full page" })).toHaveAttribute("href", "/en/satellites/south-sat");
  await panel(page).getByLabel("Hide the other satellites").check();
  await panel(page).getByRole("button", { name: "Back", exact: true }).click();
  await expect(page).toHaveURL("/en");
  await expect(panel(page).getByRole("list", { name: "Satellites" })).toContainText("West Sat");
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
  await expect(page).toHaveURL("/en?sat=south-sat");
  await expect(panel(page).getByRole("heading", { name: "South Sat" })).toBeVisible();
});

test("a city that no source names gets no guess", async ({ page }) => {
  await useSatellites(page);
  const suggestions = await suggestForTehran(page, [source("elsewhere", [42], { countries: ["DE"] })]);
  await expect(suggestions).toContainText("None of our sources names a satellite for Iran or its region.");
  await expect(suggestions.getByRole("heading", { level: 3 })).toHaveCount(0);
});

test("a city shows its landmark behind the roofs", async ({ page }) => {
  await useSatellites(page);
  await page.goto("/en");
  await chooseCity(page, "Tehran");
  await expect(scene(page).getByText("Milad Tower")).toHaveCSS("opacity", "1", { timeout: 20_000 });
  await chooseCity(page, "Paris");
  await expect(scene(page).getByText("Eiffel Tower")).toHaveCSS("opacity", "1", { timeout: 20_000 });
  await chooseCity(page, "Quito");
  await expect(scene(page).getByText("Eiffel Tower")).toHaveCount(0);
});

test("the sky opens from the scene, also at a satellite", async ({ page }) => {
  await useSatellites(page);
  await page.goto("/en?sat=south-sat");
  await chooseCity(page, "Tehran");
  await panel(page).getByRole("link", { name: "See where it is in the sky" }).click();
  await expect(page).toHaveURL("/en/sky?sat=south-sat");
  await page.goto("/en");
  await scene(page).getByRole("link", { name: "See the sky above me" }).click();
  await expect(page).toHaveURL("/en/sky");
});

test("a link to a satellite opens its details, and one below the horizon says so", async ({ page }) => {
  await useSatellites(page);
  await page.goto("/en?sat=west-sat");
  await expect(panel(page).getByRole("heading", { name: "West Sat" })).toBeInViewport();
  await chooseCity(page, "Tehran");
  await expect(scene(page).locator("canvas")).toBeVisible();
  await expect(panel(page)).toContainText("From Tehran, this satellite is below the horizon");
});

test("without WebGL the list and the details are still there", async ({ page }) => {
  await page.addInitScript(() => {
    HTMLCanvasElement.prototype.getContext = () => null;
  });
  await useSatellites(page);
  await page.goto("/en?sat=south-sat");
  await chooseCity(page, "Tehran");
  await expect(panel(page)).toContainText("From Tehran, this satellite is above the horizon.");
  await expect(scene(page).locator("canvas")).toHaveCount(0);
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

test("with reduced motion the film is a still picture of each part", async ({ page }) => {
  await useSatellites(page);
  await page.goto("/en");
  const film = page.getByRole("region", { name: "From a rooftop to the satellites" });
  for (const [button, picture] of [["Orbit", "orbit"], ["Signal", "signal"], ["Rooftop", "home"]] as const) {
    await film.getByRole("button", { name: button, exact: true }).click();
    await expect(film.getByRole("button", { name: button, exact: true })).toHaveAttribute("aria-current", "step");
    await expect(film.locator("img")).toHaveAttribute("src", `/film/${picture}-wide.webp`);
  }
  await expect(film.locator("canvas")).toHaveCount(0);
  await expect(film.getByRole("button", { name: "Play the animation" })).toBeVisible();
});

test.describe("the film", () => {
  test.use({ contextOptions: { reducedMotion: "no-preference" } });

  test("plays, pauses and jumps to the signal", async ({ page }) => {
    await useSatellites(page);
    await page.goto("/en");
    const film = page.getByRole("region", { name: "From a rooftop to the satellites" });
    await expect(film.locator("canvas")).toBeVisible({ timeout: 20_000 });
    await film.getByRole("button", { name: "Pause" }).click();
    await expect(film.getByRole("button", { name: "Play", exact: true })).toBeVisible();
    await film.getByRole("button", { name: "Signal", exact: true }).click();
    await expect(film.getByRole("button", { name: "Pause" })).toBeVisible();
    await expect(film.getByRole("button", { name: "Signal", exact: true })).toHaveAttribute("aria-current", "step", {
      timeout: 20_000,
    });
    // The list opens over the same scene.
    await film.getByRole("button", { name: "Satellites", exact: true }).click();
    await expect(page.getByRole("region", { name: "City and satellites" })).toBeVisible();
    await expect(film.locator("canvas")).toHaveCount(1);
    // On the way to the sky the camera lands on the roof first.
    await film.getByRole("button", { name: "Rooftop", exact: true }).click();
    await film.getByRole("link", { name: "See the sky above me" }).click();
    await expect(page).toHaveURL("/en/sky", { timeout: 20_000 });
  });
});
