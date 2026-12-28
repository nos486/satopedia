import { readFileSync } from "node:fs";
import { expect, test, type Page } from "@playwright/test";

/* The sky over Tehran at a fixed time, with a stretch of NASA's real path of the space station. */
const rows = readFileSync("tests/fixtures/iss-oem.txt", "utf8")
  .split("\n")
  .filter((line) => line.startsWith("2026-12-30T"))
  .map((line) => line.split(/\s+/));
const start = Date.parse(`${rows[0]![0]}Z`);
const station = { start, points: rows.map(([at, ...numbers]) => [(Date.parse(`${at}Z`) - start) / 1000, ...numbers.map(Number)]) };

async function openSky(page: Page, { at = "2026-12-30T02:39:00Z", stopped = false, path = "/en/sky", sky = { station, others: [], pages: {} } as unknown } = {}) {
  const requests: string[] = [];
  page.on("request", (request) => requests.push(request.url() + (request.postData() ?? "")));
  // The station crosses 7 km each second, so exact numbers need a stopped clock.
  await (stopped ? page.clock.setFixedTime(new Date(at)) : page.clock.setSystemTime(new Date(at)));
  await page.route("/api/sky", (route) => (sky ? route.fulfill({ json: sky as object }) : route.fulfill({ status: 503, json: {} })));
  await page.route("/api/satellites", (route) =>
    route.fulfill({
      json: [
        { slug: "south-sat", nameEn: "South Sat", nameFa: null, operator: "Tester", orbitalPosition: 42, launchDate: null, bands: [], status: "active", polSkewOffsetDeg: null, purpose: "communications", kinds: ["telecom"], layer: "geostationary" },
        { slug: "west-sat", nameEn: "West Sat", nameFa: null, operator: "Tester", orbitalPosition: -100, launchDate: null, bands: [], status: "active", polSkewOffsetDeg: null, purpose: "communications", kinds: ["telecom"], layer: "geostationary" },
      ],
    }),
  );
  await page.goto(path);
  return requests;
}

test.use({ contextOptions: { reducedMotion: "reduce" }, timezoneId: "Asia/Tehran" });

test("the space station over Tehran is where NASA's path puts it, and can be opened", async ({ page }) => {
  await openSky(page, { stopped: true });
  const over = page.getByRole("region", { name: "Over Tehran now" });
  await expect(over).toContainText("One position with fixed satellites");
  const row = over.getByRole("button", { name: /International Space Station/ });
  await expect(row).toContainText("Visible to the eye");
  await expect(row).toContainText("30°");
  await row.click();
  const card = page.getByRole("complementary", { name: "International Space Station" });
  await expect(card).toContainText("760 km");
  await expect(card).toContainText("You can see it with your eyes");
  await card.getByRole("button", { name: "Close" }).click();
  await expect(card).toHaveCount(0);
});

test("the next visible pass is listed, and can be watched ahead of its time", async ({ page }) => {
  await openSky(page, { at: "2026-12-30T00:00:00Z" });
  const passes = page.getByRole("region", { name: "When should I look up?" });
  await expect(passes.getByRole("listitem")).toHaveCount(1);
  await expect(passes).toContainText("Wednesday 06:0");
  await passes.getByRole("button", { name: "Watch it now" }).click();
  await expect(page.getByRole("complementary", { name: "International Space Station" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Now", exact: true })).toBeEnabled();
});

test("a fixed satellite says that the eye cannot see it, and one below the horizon says so", async ({ page }) => {
  await openSky(page, { path: "/en/sky?sat=south-sat" });
  const card = page.getByRole("complementary", { name: "South Sat" });
  await expect(card).toContainText("The eye cannot see it");
  await expect(card).toContainText("196°");
  await expect(card).toContainText("47°");
  await openSky(page, { path: "/en/sky?sat=west-sat" });
  await expect(page.getByRole("complementary", { name: "West Sat" })).toContainText("below the horizon");
});

test("by day the eye mode is honest, and tonight is one press away", async ({ page }) => {
  await openSky(page, { at: "2026-12-30T08:00:00Z" });
  await page.getByText("Only my eyes").click();
  await expect(page.getByText("It is day. The eye finds only the Sun")).toBeVisible();
  await page.getByRole("button", { name: "Go to tonight" }).click();
  await expect(page.getByText("This is what you see from a large city")).toBeVisible();
});

test("satellites can be hidden, and the city never leaves the browser", async ({ page }) => {
  const requests = await openSky(page);
  await page.getByRole("button", { name: "Change city" }).click();
  const field = page.getByRole("combobox", { name: "Your city" });
  await field.click();
  await field.fill("Shiraz");
  await expect(page.getByRole("option").first()).toBeVisible();
  await field.press("Enter");
  await expect(page.getByRole("region", { name: "Over Shiraz now" })).toBeVisible();
  const passing = page.getByRole("button", { name: "Passing satellites" });
  await expect(passing).toHaveAttribute("aria-pressed", "true");
  await passing.click();
  await expect(passing).toHaveAttribute("aria-pressed", "false");
  expect(requests.filter((request) => /shiraz|29\.6|52\.5/i.test(request))).toEqual([]);
});

test("without WebGL and without orbits the page still works", async ({ page }) => {
  await page.addInitScript(() => {
    HTMLCanvasElement.prototype.getContext = () => null;
  });
  await openSky(page, { sky: null });
  await expect(page.getByRole("img", { name: /^Map of the sky/ })).toBeVisible();
  await expect(page.getByText("The paths of passing satellites could not be loaded")).toBeVisible();
  await expect(page.locator("canvas")).toHaveCount(0);
});
