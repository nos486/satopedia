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

const scene = (page: Page) => page.getByRole("region", { name: "From a rooftop to the satellites" });
const panel = (page: Page) => page.getByRole("region", { name: "City and satellites" });

test("the home page lists what is above the city, and keeps the city in the browser", async ({ page }) => {
  const requests: string[] = [];
  page.on("request", (request) => requests.push(request.url() + (request.postData() ?? "")));
  await useSatellites(page);
  await page.goto("/en");
  await chooseCity(page, "Tehran");
  await scene(page).getByRole("button", { name: "See the satellites" }).click();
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
  await panel(page).getByRole("button", { name: "All satellites" }).click();
  await expect(page).toHaveURL("/en");
  await expect(panel(page).getByRole("list", { name: "Satellites" })).toContainText("West Sat");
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
  });
});
