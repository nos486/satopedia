import { expect, test } from "@playwright/test";

const paths = ["", "/satellites", "/align", "/lab/polarization", "/learn", "/learn/lnb", "/sources"];

for (const [locale, dir] of [["fa", "rtl"], ["en", "ltr"]] as const) {
  for (const path of paths) {
    test(`/${locale}${path} has the right language and fits a phone`, async ({ page }) => {
      await page.setViewportSize({ width: 360, height: 740 });
      const response = await page.goto(`/${locale}${path}`);
      expect(response?.status()).toBe(200);
      await expect(page.locator("html")).toHaveAttribute("lang", locale);
      await expect(page.locator("html")).toHaveAttribute("dir", dir);
      await expect(page.locator("h1")).toHaveCount(1);
      const overflow = await page.evaluate(
        () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
      );
      expect(overflow).toBe(0);
    });
  }
}

for (const [browserLocale, expected] of [["en-US", "/en"], ["fa-IR", "/fa"], ["de-DE", "/fa"]] as const) {
  test(`a first visit from a ${browserLocale} browser opens ${expected}`, async ({ browser, baseURL }) => {
    const context = await browser.newContext({ locale: browserLocale, baseURL });
    const page = await context.newPage();
    await page.goto("/");
    await expect(page).toHaveURL(expected);
    await context.close();
  });
}

test("switching language keeps the page and its filters, and is remembered", async ({ page }) => {
  await page.goto("/fa/satellites?band=Ku&position=42");
  await page.getByRole("link", { name: "English" }).click();
  await expect(page).toHaveURL("/en/satellites?band=Ku&position=42");
  await expect(page.locator("html")).toHaveAttribute("dir", "ltr");
  await page.getByRole("link", { name: "فارسی" }).click();
  await expect(page).toHaveURL("/fa/satellites?band=Ku&position=42");
  await expect(page.locator("html")).toHaveAttribute("dir", "rtl");
  await page.goto("/");
  await expect(page).toHaveURL("/fa");
});

test("the menu marks the current page", async ({ page }) => {
  await page.goto("/en");
  const nav = page.getByRole("navigation", { name: "Site sections" });
  await nav.getByRole("link", { name: "Signal lab" }).click();
  await expect(page).toHaveURL("/en/lab/polarization");
  await expect(nav.locator("[aria-current=page]")).toHaveText("Signal lab");
});

test("an unknown address gives a translated 404", async ({ page }) => {
  const response = await page.goto("/fa/no-such-page");
  expect(response?.status()).toBe(404);
  await expect(page.locator("h1")).toHaveText("این صفحه پیدا نشد");
});

test("no page asks another host for anything", async ({ page, baseURL }) => {
  const foreign: string[] = [];
  page.on("request", (request) => {
    if (!request.url().startsWith(baseURL!) && !request.url().startsWith("data:")) foreign.push(request.url());
  });
  for (const path of ["/fa", "/fa/align", "/fa/lab/polarization"]) {
    await page.goto(path);
    await page.locator("h1").waitFor();
    await page.waitForLoadState("networkidle");
  }
  expect(foreign).toEqual([]);
});
