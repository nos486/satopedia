import { expect, test } from "@playwright/test";

test.use({ contextOptions: { reducedMotion: "reduce" } });

test("every model is listed, and the address keeps the one that is shown", async ({ page }) => {
  await page.goto("/en/models");
  await expect(page.getByRole("figure")).toContainText("International Space Station");
  await page.getByRole("button", { name: "Milad Tower" }).click();
  await expect(page.getByRole("figure")).toContainText("Tehran, \u2066435 m\u2069 high");
  await expect(page.locator("canvas")).toBeVisible();
  await page.getByRole("button", { name: "Night" }).click();
  await expect(page.getByRole("button", { name: "Night" })).toHaveAttribute("aria-pressed", "true");
  await expect(page).toHaveURL("/en/models?m=milad");
  await page.reload();
  await expect(page.getByRole("figure")).toContainText("Milad Tower");
});

test("an unknown model in the address shows the first one", async ({ page }) => {
  await page.goto("/fa/models?m=nothing");
  await expect(page.getByRole("figure")).toContainText("ایستگاه فضایی بین‌المللی");
});

test("a model is only downloaded when it is asked for, and from the site itself", async ({ page }) => {
  const files: string[] = [];
  page.on("request", (request) => files.push(request.url()));
  await page.goto("/en/models?m=hubble", { waitUntil: "networkidle" });
  await expect(page.locator("canvas")).toBeVisible();
  const before = files.length;
  const more = page.waitForRequest(/\.js$/);
  await page.getByRole("button", { name: "Milad Tower" }).click();
  await more;
  expect(files.length - before).toBeLessThan(4);
  expect(files.filter((file) => !/^(http:\/\/localhost|blob:|data:)/.test(file))).toEqual([]);
});
