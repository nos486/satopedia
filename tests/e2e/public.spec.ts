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
  ...more,
});

/** Gives the interactive pages a list of their own, whatever the database holds. */
async function useSatellites(page: Page) {
  await page.route("/api/satellites", (route) =>
    route.fulfill({
      json: [
        satellite("west-sat", "West Sat", -100),
        satellite("south-sat", "South Sat", 42),
        satellite("rain-sat", "Rain Sat", 60, { purpose: "weather" }),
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

async function useCoverage(page: Page) {
  await page.route("/api/coverage", (route) =>
    route.fulfill({
      json: [
        source("region", [42], { regions: ["middle-east"], tvChannels: 900 }),
        source("named", [13], {
          countries: ["IR"],
          networks: [{ name: "Test Network", country: "IR", sourceUrl: null }],
        }),
        source("elsewhere", [19.2], { countries: ["DE"], tvChannels: 999 }),
        source("below", [-100], { countries: ["IR"] }),
      ],
    }),
  );
}

async function chooseCity(page: Page, query: string) {
  const field = page.getByRole("combobox", { name: "Your city" });
  await field.click();
  await field.fill(query);
  await expect(page.getByRole("option").first()).toBeVisible();
  await field.press("Enter");
}

test.use({ contextOptions: { reducedMotion: "reduce" } });

test("a dish in Tehran for 42°E gets the numbers of the reference table", async ({ page }) => {
  await useSatellites(page);
  await page.goto("/en/align?sat=south-sat");
  await chooseCity(page, "تهران");
  const numbers = page.getByRole("region", { name: "Dish settings in Tehran" });
  await expect(numbers).toContainText("195.8°");
  await expect(numbers).toContainText("47.4°");
  await expect(numbers).toContainText("12.8°");
  await expect(numbers).toContainText("clockwise");
});

test("an orbital position can be typed when there is no satellite list", async ({ page }) => {
  await page.route("/api/satellites", (route) => route.fulfill({ status: 503, json: {} }));
  await page.goto("/en/align");
  await chooseCity(page, "Tehran");
  await page.getByRole("button", { name: "Type an orbital position instead" }).click();
  await page.getByLabel("Orbital position").fill("13");
  await expect(page.getByRole("region", { name: "Dish settings in Tehran" })).toContainText("233.6°");
  await expect(page).toHaveURL("/en/align?pos=13");
  await page.getByText("West", { exact: true }).click();
  await page.getByLabel("Orbital position").fill("100");
  await expect(page.getByText("below the horizon. It cannot be received")).toBeVisible();
});

test("the practice dish can be aligned from the keyboard", async ({ page }) => {
  await page.goto("/en/align?pos=42");
  await chooseCity(page, "Tehran");
  await page.getByRole("radio", { name: "Let me try" }).focus();
  await page.keyboard.press("Space");
  const signal = page.getByRole("meter");
  await expect(signal).toHaveAttribute("aria-valuenow", "0");
  for (const [name, value] of [["True azimuth", "196"], ["Elevation", "47.5"], ["LNB rotation", "13"]] as const) {
    await page.getByRole("slider", { name }).fill(value);
  }
  await expect(signal).toHaveAttribute("aria-valuenow", "100");
  await page.getByRole("slider", { name: "LNB rotation" }).press("ArrowRight");
  await expect(page.getByRole("slider", { name: "LNB rotation" })).toHaveValue("14");
});

test("the home page lists what is above the city, and keeps the city in the browser", async ({ page }) => {
  const requests: string[] = [];
  page.on("request", (request) => requests.push(request.url() + (request.postData() ?? "")));
  await useSatellites(page);
  await page.goto("/en");
  await chooseCity(page, "Tehran");
  const sky = page.getByRole("region", { name: "The sky over Tehran" }).first();
  await expect(sky).toContainText("South Sat");
  await expect(sky).not.toContainText("West Sat");
  await expect(sky).not.toContainText("Rain Sat");
  await page.getByLabel("Other kinds of satellites too").check();
  await expect(sky).toContainText("Rain Sat");

  await page.reload();
  await expect(page.getByRole("combobox", { name: "Your city" })).toHaveValue("Tehran");
  expect(requests.filter((request) => /tehran|35\.6|51\.3/i.test(request))).toEqual([]);
});

test("a city gets suggestions from sources that name its country or region", async ({ page }) => {
  const requests: string[] = [];
  page.on("request", (request) => requests.push(request.url() + (request.postData() ?? "")));
  await useSatellites(page);
  await useCoverage(page);
  await page.goto("/en");
  await chooseCity(page, "Tehran");
  const suggestions = page.getByRole("region", { name: "Suggestions for Tehran" });
  await expect(suggestions.getByRole("heading", { level: 3 })).toHaveText(["13°E", "42°E"]);
  await expect(suggestions).toContainText("The source names Iran among the countries it serves.");
  await expect(suggestions).toContainText("Test Network");
  await expect(suggestions).toContainText("The source names the region (the Middle East), not Iran itself.");
  expect(requests.filter((request) => /tehran|35\.6|51\.3|=IR/i.test(request))).toEqual([]);

  await suggestions.getByRole("button", { name: "Show on the globe" }).click();
  await expect(page).toHaveURL("/en?sat=south-sat");
  await suggestions.getByRole("link", { name: "Align the dish" }).first().click();
  await expect(page).toHaveURL("/en/align?pos=13");
  await expect(page.getByRole("region", { name: "Dish settings in Tehran" })).toContainText("233.6°");
});

test("the dish page offers the suggestions until a satellite is chosen", async ({ page }) => {
  await useSatellites(page);
  await useCoverage(page);
  await page.goto("/en/align");
  await chooseCity(page, "Tehran");
  const suggestions = page.getByRole("region", { name: "Suggestions for Tehran" });
  await suggestions.getByRole("button", { name: "Choose for alignment" }).nth(1).click();
  await expect(page).toHaveURL("/en/align?sat=south-sat");
  await expect(page.getByRole("region", { name: "Dish settings in Tehran" })).toContainText("195.8°");
  await expect(suggestions).toHaveCount(0);
});

test("a place that no source names gets no guess", async ({ page }) => {
  await useSatellites(page);
  await page.route("/api/coverage", (route) => route.fulfill({ json: [source("elsewhere", [42], { countries: ["DE"] })] }));
  await page.goto("/en");
  await chooseCity(page, "Tehran");
  await expect(page.getByRole("region", { name: "Suggestions for Tehran" })).toContainText(
    "None of our sources names a satellite for Iran or its region.",
  );
});

test("the globe draws, and a satellite below the horizon says so", async ({ page }) => {
  await useSatellites(page);
  await page.goto("/en?sat=west-sat");
  await chooseCity(page, "Tehran");
  await expect(page.locator("canvas")).toBeVisible();
  await expect(page.getByText("From Tehran, this satellite is below the horizon")).toBeVisible();
});

test("without WebGL every number is still there", async ({ page }) => {
  await page.addInitScript(() => {
    HTMLCanvasElement.prototype.getContext = () => null;
  });
  await useSatellites(page);
  await page.goto("/en?sat=south-sat");
  await chooseCity(page, "Tehran");
  await expect(page.getByText("Your browser cannot show the 3D scene.")).toBeVisible();
  await expect(page.getByText("195.8°").first()).toBeVisible();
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

test("a link to a satellite opens the page at the globe", async ({ page }) => {
  await useSatellites(page);
  await page.goto("/en?sat=south-sat");
  await expect(page.getByRole("heading", { name: "Which satellites can your city see?" })).toBeInViewport();
  await expect(page.getByRole("combobox", { name: "Your city" })).toBeInViewport();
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
  });
});
