import { readFileSync } from "node:fs";
import { expect, test, type Page } from "@playwright/test";

/* The sky over Tehran at a fixed time, with a stretch of NASA's real path of the space station. */
const rows = readFileSync("tests/fixtures/iss-oem.txt", "utf8")
  .split("\n")
  .filter((line) => line.startsWith("2026-12-30T"))
  .map((line) => line.split(/\s+/));
const start = Date.parse(`${rows[0]![0]}Z`);
const station = { start, points: rows.map(([at, ...numbers]) => [(Date.parse(`${at}Z`) - start) / 1000, ...numbers.map(Number)]) };

const noaa = (JSON.parse(readFileSync("tests/fixtures/satnogs.json", "utf8")) as Record<string, string | number>[]).find((row) => row.norad_cat_id === 43013)!;
const known = (slug: string, kind: string, layer: string) => ({ slug, purpose: null, kinds: [kind], layer });
const orbits = {
  station,
  others: [],
  faint: [{ id: 43013, name: "NOAA 20", line1: noaa.tle1, line2: noaa.tle2 }],
  gps: [],
  pages: { 25544: known("iss", "crewed", "lowest"), 43013: known("noaa-20", "weather", "low") },
};
const TEHRAN = { nameEn: "Tehran", nameFa: "تهران", country: "IR", lat: 35.6892, lon: 51.389 };

async function openSky(page: Page, { at = "2026-12-30T02:39:00Z", stopped = false, path = "/en/sky", sky = orbits as unknown } = {}) {
  const requests: string[] = [];
  page.on("request", (request) => requests.push(request.url() + (request.postData() ?? "")));
  // The station crosses 7 km each second, so exact numbers need a stopped clock.
  await (stopped ? page.clock.setFixedTime(new Date(at)) : page.clock.setSystemTime(new Date(at)));
  await page.addInitScript((place) => localStorage.setItem("satopedia-observer", JSON.stringify({ state: { place }, version: 1 })), TEHRAN);
  await page.route("/api/sky", (route) => (sky ? route.fulfill({ json: sky as object }) : route.fulfill({ status: 503, json: {} })));
  await page.route("/api/satellites", (route) =>
    route.fulfill({
      json: [
        { slug: "south-sat", nameEn: "South Sat", orbitalPosition: 42 },
        { slug: "west-sat", nameEn: "West Sat", orbitalPosition: -100 },
      ].map((one) => ({ ...one, nameFa: null, operator: "Tester", launchDate: null, bands: [], status: "active", polSkewOffsetDeg: null, purpose: "communications", kinds: ["tv", "telecom"], layer: "geostationary" })),
    }),
  );
  await page.goto(path);
  return requests;
}
const sky = (page: Page) => page.getByRole("region", { name: "The sky through your eyes" });

test.use({ contextOptions: { reducedMotion: "reduce" }, timezoneId: "Asia/Tehran" });

test("the space station over Tehran is where NASA's path puts it, and the eye can see it", async ({ page }) => {
  await openSky(page, { stopped: true, path: "/en/sky?sat=iss" });
  await expect(sky(page)).toContainText("You can see it with your eyes");
  await expect(sky(page)).toContainText(/30°\W* above the horizon/);
});

test("the next visible pass is listed, and can be watched ahead of its time", async ({ page }) => {
  await openSky(page, { at: "2026-12-30T00:00:00Z" });
  await sky(page).getByRole("button", { name: "When should I look up?" }).click();
  const passes = sky(page).getByRole("region", { name: "When should I look up?" });
  await expect(passes.getByRole("listitem")).toHaveCount(1);
  await expect(passes).toContainText("Wednesday 06:0");
  await passes.getByRole("button", { name: "Watch it now" }).click();
  await expect(page).toHaveURL(/iss$/);
  await expect(sky(page)).toContainText("You can see it with your eyes");
});

test("a fixed satellite says that the eye cannot see it, and one below the horizon says so", async ({ page }) => {
  await openSky(page, { path: "/en/sky?sat=south-sat" });
  await expect(sky(page)).toContainText("The eye cannot see it");
  await expect(sky(page)).toContainText(/47°\W* above the horizon/);
  await openSky(page, { path: "/en/sky?sat=west-sat" });
  await expect(sky(page)).toContainText("below the horizon");
});

test("a filter with nothing in this sky says so", async ({ page }) => {
  await openSky(page, { path: "/en/sky?kind=weather" });
  await expect(sky(page).getByRole("button", { name: "Only my eyes" })).toBeVisible();
  await expect(sky(page).getByText("No satellite of this choice")).toHaveCount(0);
  await openSky(page, { path: "/en/sky?kind=science" });
  await expect(sky(page).getByText("No satellite of this choice")).toBeVisible();
});

test("by day the eye mode is honest, and tonight is one press away", async ({ page }) => {
  await openSky(page, { at: "2026-12-30T08:00:00Z" });
  await sky(page).getByRole("button", { name: "Only my eyes" }).click();
  await expect(sky(page)).toContainText("It is day. The eye finds only the Sun");
  await sky(page).getByRole("button", { name: /^Time/ }).click();
  await sky(page).getByRole("button", { name: "Go to tonight" }).click();
  await expect(sky(page)).toContainText("This is what you see from a large city");
});

test("the city stays in the browser", async ({ page }) => {
  const requests = await openSky(page);
  await expect(sky(page).getByRole("button", { name: "Only my eyes" })).toBeVisible();
  expect(requests.length).toBeGreaterThan(3);
  expect(requests.filter((request) => /tehran|35\.6|51\.3/i.test(request))).toEqual([]);
});

test("without WebGL and without orbits there is a map of the sky", async ({ page }) => {
  await page.addInitScript(() => {
    HTMLCanvasElement.prototype.getContext = () => null;
  });
  await openSky(page, { sky: null });
  await expect(page.getByRole("img", { name: /^Map of the sky/ })).toBeVisible();
  await sky(page).getByRole("button", { name: "When should I look up?" }).click();
  await expect(page.getByText("The paths of passing satellites could not be loaded")).toBeVisible();
  await expect(page.locator("canvas")).toHaveCount(0);
});

test("the satellites a phone hears are counted, explained, and shown one after another", async ({ page }) => {
  // Four made-up satellites in each of six planes, so that some are up from everywhere.
  const gps = Array.from({ length: 24 }, (_, i) => ({
    prn: i + 1, at: Date.parse("2026-12-30T00:00:00Z"), weekSeconds: 0, eccentricity: 0, inclination: 0.96, nodeRate: 0, rootOfAxis: 5153.6,
    node: (Math.floor(i / 4) * Math.PI) / 3, perigee: 0, anomaly: ((i % 4) * Math.PI) / 2 + Math.floor(i / 4) * 0.26,
  }));
  const pages = Object.fromEntries(gps.map(({ prn }) => [-prn, { ...known("", "navigation", "medium"), slug: null, group: "gps" }]));
  await openSky(page, { stopped: true, path: "/en/sky?kind=navigation", sky: { ...orbits, gps, pages: { ...orbits.pages, ...pages } } });
  await expect(sky(page)).toContainText(/\d+ of the 24 satellites in this choice/);
  await expect(sky(page)).toContainText("it only listens");
  await page.getByRole("button", { name: "See them one by one" }).click();
  const title = sky(page).getByRole("heading", { name: /GPS PRN/ });
  const first = await title.textContent();
  await expect(sky(page)).toContainText(/Its signal comes from \W*2\d,\d{3}/);
  await page.getByRole("button", { name: "Next", exact: true }).click();
  await expect(title).not.toHaveText(first!);
  await page.getByRole("button", { name: "Previous" }).click();
  await expect(title).toHaveText(first!);
});

test.describe("on a phone", () => {
  test.use({ viewport: { width: 390, height: 780 }, hasTouch: true, isMobile: true, permissions: ["accelerometer", "gyroscope", "magnetometer"] });

  /** A camera that shows one colour, and a phone that is held to the south, 40 degrees up. */
  const phone = (page: Page, hasCamera = true, azimuth = 175) =>
    page.addInitScript(({ hasCamera, azimuth }) => {
      Object.defineProperty(navigator, "mediaDevices", {
        value: {
          getUserMedia: async () => {
            if (!hasCamera) throw new DOMException("", "NotAllowedError");
            const canvas = Object.assign(document.createElement("canvas"), { width: 540, height: 960 });
            const paint = () => {
              const context = canvas.getContext("2d")!;
              context.fillStyle = "#7fb0dc";
              context.fillRect(0, 0, 540, 960);
            };
            setInterval(paint, 100);
            const stream = canvas.captureStream(10);
            Object.assign(window, { cameraTrack: stream.getVideoTracks()[0] });
            return stream;
          },
        },
      });
      setInterval(() => window.dispatchEvent(new DeviceOrientationEvent("deviceorientationabsolute", { alpha: 360 - azimuth, beta: 130, gamma: 0, absolute: true })), 50);
    }, { hasCamera, azimuth });

  test("the satellites stand over the camera's picture, which goes nowhere", async ({ page }) => {
    await phone(page);
    const requests = await openSky(page);
    await sky(page).getByRole("button", { name: "Show it over my camera" }).click();
    await expect(page.locator("video")).toHaveCount(1);
    await expect(sky(page)).toContainText("The picture never leaves your phone");
    // The camera looks south, where the fixed satellites are, and the compass is corrected.
    await expect(sky(page).getByText("South Sat")).toBeVisible();
    const before = requests.length;
    await page.waitForTimeout(500);
    expect(requests.slice(before)).toEqual([]);
    await sky(page).getByRole("button", { name: "Turn the camera off" }).click();
    await expect(page.locator("video")).toHaveCount(0);
    expect(await page.evaluate(() => (window as unknown as { cameraTrack: MediaStreamTrack }).cameraTrack.readyState)).toBe("ended");
  });

  test("the camera leads to a chosen satellite, without the page that would cover it", async ({ page }) => {
    await phone(page, true, 90);
    await openSky(page, { path: "/en/sky?sat=south-sat" });
    await sky(page).getByRole("button", { name: "Find it with my camera" }).click();
    await expect(page).not.toHaveURL(/south-sat/);
    await expect(sky(page).getByRole("heading", { name: "South Sat" })).toBeVisible();
    // The phone points to the east, so an arrow says how far to turn.
    await expect(sky(page).getByText(/^\d\d°$/)).toBeVisible();
  });

  test("the way back up closes the camera", async ({ page }) => {
    await phone(page);
    await openSky(page);
    await sky(page).getByRole("button", { name: "Show it over my camera" }).click();
    await expect(page.locator("video")).toHaveCount(1);
    await page.getByRole("button", { name: "Back up" }).click();
    await expect(page.locator("video")).toHaveCount(0);
    expect(await page.evaluate(() => (window as unknown as { cameraTrack: MediaStreamTrack }).cameraTrack.readyState)).toBe("ended");
  });

  test("a refused camera is explained", async ({ page }) => {
    await phone(page, false);
    await openSky(page);
    await sky(page).getByRole("button", { name: "Show it over my camera" }).click();
    await expect(sky(page)).toContainText("The camera did not open");
    await expect(page.locator("video")).toHaveCount(0);
  });
});
