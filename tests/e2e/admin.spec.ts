import { readFile } from "node:fs/promises";
import { expect, test, type Page } from "@playwright/test";
import { celestrakCsv, gcatFiles } from "../fixtures/sources";
import { unpackSpacecraft, type PackedSpacecraft } from "../../src/lib/spacecraft";

// The tests share one database and follow an admin's first day, so their order matters.
test.describe.configure({ mode: "serial" });

const PASSWORD = "a long test password";
const PANEL_PAGES = [
  "/admin",
  "/admin/satellites",
  "/admin/satellites/new",
  "/admin/coverage",
  "/admin/sync",
  "/admin/history",
  "/admin/tools",
];
const API = [
  "/api/admin/backup",
  "/api/admin/gaps",
  "/api/admin/export/satellites",
  "/api/admin/export/coverage",
  "/api/admin/no-such-thing",
];

let page: Page;

test.beforeAll(async ({ browser, baseURL }) => {
  page = await (await browser.newContext({ baseURL })).newPage();
});
test.afterAll(() => page.context().close());

async function signIn(target: Page, password: string) {
  await target.goto("/admin/login");
  await target.getByLabel("نام کاربری").fill("admin");
  await target.getByLabel("رمز عبور").fill(password);
  await target.getByRole("button", { name: "ورود" }).click();
}

// Next.js keeps an empty alert of its own on every page.
const alert = (target: Page) => target.locator("div[role=alert]:not([id])");
// Each part of a page has its own button.
const save = (part = "ذخیره") => page.getByRole("button", { name: part, exact: true }).click();

test("without a session every page leads to login and every API answers 401", async ({ request }) => {
  for (const path of [...PANEL_PAGES, "/admin/password"]) {
    await page.goto(path);
    await expect(page).toHaveURL("/admin/login");
  }
  for (const path of API) {
    expect((await request.get(path)).status(), path).toBe(401);
    expect((await request.post(path)).status(), path).toBe(path.endsWith("thing") ? 401 : 405);
  }
});

test("admin/admin opens nothing but the new password page", async () => {
  await signIn(page, "admin");
  await expect(page).toHaveURL("/admin/password");
  for (const path of PANEL_PAGES) {
    await page.goto(path);
    await expect(page).toHaveURL("/admin/password");
  }
  for (const path of API) expect((await page.request.get(path)).status(), path).toBe(403);
});

test("the session cookie is closed to scripts and other sites", async () => {
  const [cookie] = (await page.context().cookies()).filter((c) => c.name === "satopedia_admin");
  expect(cookie).toMatchObject({ httpOnly: true, secure: true, sameSite: "Lax" });
});

test("a new password opens the panel, and admin/admin stops working", async ({ browser, baseURL }) => {
  await page.goto("/admin/password");
  await page.getByLabel("رمز فعلی").fill("admin");
  await page.getByLabel("رمز جدید", { exact: false }).first().fill(PASSWORD);
  await page.getByLabel("تکرار رمز جدید").fill(PASSWORD);
  await page.getByRole("button", { name: "ذخیره رمز" }).click();
  await expect(page).toHaveURL("/admin");

  const other = await (await browser.newContext({ baseURL })).newPage();
  await signIn(other, "admin");
  await expect(alert(other)).toHaveText("نام کاربری یا رمز عبور درست نیست.");
  await other.context().close();
});

test("the panel is Persian, right to left and hidden from search engines", async () => {
  const response = await page.goto("/admin");
  expect(response?.headers()["x-robots-tag"]).toContain("noindex");
  await expect(page.locator("html")).toHaveAttribute("dir", "rtl");
  await expect(page.locator("html")).toHaveAttribute("lang", "fa");
  for (const path of ["/admin/transponders", "/admin/drafts", "/admin/encyclopedia", "/admin/import", "/admin/clear"]) {
    expect((await page.goto(path))?.status(), path).toBe(404);
  }
});

test("a satellite can be added and edited, and what the admin changed is locked", async () => {
  await page.goto("/admin/satellites/new");
  await page.getByLabel("شناسه", { exact: true }).fill("Bad Slug");
  await page.getByLabel("نام انگلیسی").fill("Test Sat");
  await page.getByLabel("نام فارسی").fill("ماهواره آزمایشی");
  await page.getByLabel("موقعیت مداری").fill("42");
  await page.getByLabel("اپراتور").fill("Tester");
  await page.getByLabel("نام منبع").fill("Test");
  await page.getByLabel("Ku").check();
  await save("ذخیره مشخصات");
  await expect(alert(page)).toContainText("شناسه");
  await expect(page.getByLabel("نام فارسی")).toHaveValue("ماهواره آزمایشی");
  await expect(page.getByLabel("Ku")).toBeChecked();

  await page.getByLabel("شناسه", { exact: true }).fill("test-sat");
  await save("ذخیره مشخصات");
  await expect(page).toHaveURL(/\/admin\/satellites\/test-sat/);
  await page.getByLabel("شماره NORAD").fill("12345");
  await save("ذخیره مشخصات");
  await expect(page.getByRole("status")).toHaveText("ذخیره شد.");
  await expect(page.getByLabel("شماره NORAD").and(page.locator("[type=checkbox]"))).toBeVisible();
});

test("the public pages show the new satellite at once, in both languages", async ({ browser, baseURL }) => {
  const visitor = await (await browser.newContext({ baseURL })).newPage();
  for (const [locale, name] of [["fa", "ماهواره آزمایشی"], ["en", "Test Sat"]] as const) {
    await visitor.goto(`/${locale}/satellites?layer=geostationary`);
    await visitor.getByRole("button", { name }).click();
    await expect(visitor).toHaveURL(`/${locale}/satellites/test-sat?layer=geostationary`);
    await expect(visitor.getByRole("heading", { level: 2, name, exact: true })).toBeVisible();
    await visitor.reload();
    await expect(visitor.locator("h1")).toHaveText(name);
    await expect(visitor.getByText("12345")).toBeVisible();
  }
  await visitor.context().close();
});

test("a CSV file is previewed before it is saved", async () => {
  const csv = [
    "slug,name_en,operator,orbital_position,norad_id",
    "test-sat,Test Sat,Tester,42,54321", // locked: the admin typed this number
    "second-sat,Second Sat,Tester,10,", // new
    "third-sat,Third Sat,Tester,12,", // new, but unticked below
    "bad-sat,Bad Sat,Tester,oops,", // broken
  ].join("\n");
  await page.goto("/admin/tools");
  await page.getByLabel("فایل CSV").setInputFiles({ name: "s.csv", mimeType: "text/csv", buffer: Buffer.from(csv) });
  await page.getByRole("button", { name: "پیش‌نمایش" }).click();
  await expect(page.locator("dd")).toHaveText(["2", "0", "1", "1"]);
  await page.getByLabel("وارد شود Third Sat").uncheck();
  await page.getByRole("button", { name: "وارد کردن 1 ردیف" }).click();
  await expect(page.getByText("1 ردیف وارد شد.")).toBeVisible();
  await page.goto("/admin/satellites?layer=geostationary");
  await expect(page.getByText("2 نتیجه")).toBeVisible();
});

test("history undoes a change", async () => {
  await page.goto("/admin/history");
  const latest = page.locator("ol > li").first();
  await expect(latest).toContainText("ورود فایل");
  await latest.getByRole("button", { name: "برگرداندن" }).click();
  await expect(page.locator("ol > li").first()).toContainText("برگرداندن تغییر");
  await page.goto("/admin/satellites?layer=geostationary");
  await expect(page.getByText("1 نتیجه")).toBeVisible();
});

test("exports and the backup download", async () => {
  await page.goto("/admin/tools");
  for (const [name, content] of [
    ["خروجی CSV ماهواره‌های زمین‌ثابت", "test-sat"],
    ["خروجی CSV شبکه‌ها و کشورها", "area_en"],
    ["پشتیبان دیتابیس (SQL)", 'INSERT INTO "satellites"'],
  ] as const) {
    const [download] = await Promise.all([
      page.waitForEvent("download"),
      page.getByRole("link", { name }).click(),
    ]);
    const body = await readFile(await download.path(), "utf8");
    expect(body).toContain(content);
    expect(body).not.toContain("scrypt$");
  }
});

const asFiles = (files: Record<string, string>) =>
  Object.entries(files).map(([name, text]) => ({ name, mimeType: "text/plain", buffer: Buffer.from(text) }));

async function syncFrom(files: Record<string, string>) {
  await page.goto("/admin/sync");
  await page.getByText("اگر گرفتن خودکار کار نکرد").click();
  await page.getByLabel("فایل‌ها").setInputFiles(asFiles(files));
  await page.getByRole("button", { name: "به‌روزرسانی از فایل" }).click();
}

test("a sync from files fills the satellite list and reports what is missing", async () => {
  const { active, geotab, orgs } = gcatFiles([
    { norad: 40984, name: "Turksat 4B", lon: "50.02E" },
    { norad: 20580, name: "Test Telescope", orbit: "LEO/I", category: "AST" },
    ...Array.from({ length: 100 }, (_, i) => ({ norad: 90000 + i, name: `Starlink-${i + 1}`, orbit: "LEO/I" })),
  ]);
  await syncFrom({ active, geotab });
  await expect(alert(page)).toContainText("هر سه فایل");
  await syncFrom({ active, geotab, orgs });
  await expect(page.getByText("به‌روزرسانی انجام شد.")).toBeVisible();
  await syncFrom({ celestrak: celestrakCsv([{ norad: 40984, lon: 42 }]) });
  await expect(page.getByText("به‌روزرسانی انجام شد.")).toBeVisible();
  await page.reload();
  await expect(page.getByRole("link", { name: /Turksat 4B, 50°/ })).toBeVisible(); // measured at 42°

  const download = page.waitForEvent("download");
  await page.getByRole("link", { name: "دریافت CSV کمبودها" }).click();
  expect(await readFile(await (await download).path(), "utf8")).toContain("turksat-4b,Turksat 4B,Intelsat US,50");
});

test("satellites of other orbits have a list and pages of their own", async ({ browser, baseURL }) => {
  const visitor = await (await browser.newContext({ baseURL })).newPage();
  await visitor.goto("/fa/satellites");
  const list = visitor.getByRole("list", { name: "فهرست ماهواره‌ها" });
  await expect(list.getByRole("button", { name: /Starlink/ })).toContainText("100 ماهواره");
  await visitor.getByRole("radio", { name: "علمی" }).check({ force: true });
  await expect(list.getByRole("button", { name: /Starlink/ })).toHaveCount(0); // the list has settled
  await visitor.getByRole("radio", { name: /^لایه پایین/ }).check({ force: true });
  await expect(visitor.getByText("1 مورد", { exact: true })).toBeVisible();
  await list.getByRole("button", { name: /Test Telescope/ }).click();
  await expect(visitor.getByRole("heading", { level: 2, name: "Test Telescope" })).toBeVisible();
  await visitor.goto("/en/satellites/starlink-fleet");
  await expect(visitor.getByText(/^100 satellites ·/)).toBeVisible();
  await expect(visitor.getByText(/100\W* satellites at/)).toBeVisible();
  const fleet = await (await visitor.request.get("/api/satellites/starlink-fleet")).json();
  expect(fleet).toMatchObject({ members: 100, kinds: ["telecom", "internet"], group: "starlink", layer: "low", orbitalPosition: null, coverage: [] });
  const others = ((await (await visitor.request.get("/api/spacecraft")).json()) as PackedSpacecraft[]).map(unpackSpacecraft);
  expect(others.find((s) => s.slug === "test-telescope")).toMatchObject({ kinds: ["science"], layer: "low", group: null, members: null });
  expect((await visitor.request.get("/api/satellites/no-such-satellite")).status()).toBe(404);
  expect((await visitor.goto("/en/satellites/no-such-satellite"))!.status()).toBe(404);
  expect((await visitor.request.get("/api/photos/none.jpg")).status()).toBe(404);
  await visitor.context().close();
});

test("an admin's own text and picture replace what is shown for a satellite", async ({ browser, baseURL }) => {
  const png = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==", "base64");
  await page.goto("/admin/satellites");
  await page.getByLabel("نوع").selectOption("science");
  await page.getByLabel("لایه مدار").selectOption("low");
  await page.getByRole("button", { name: "جست‌وجو" }).click();
  await expect(page.getByText("1 نتیجه")).toBeVisible();
  await page.getByRole("link", { name: "ویرایش", exact: true }).click();
  await page.getByLabel("توضیح فارسی").fill("متن آزمایشی من");
  await page.getByLabel("عکس تازه").setInputFiles({ name: "a.png", mimeType: "image/png", buffer: png });
  await save("ذخیره توضیح، عکس و مدل");
  await expect(alert(page)).toContainText("نام عکاس و مجوز");
  await expect(page.getByLabel("توضیح فارسی")).toHaveValue("متن آزمایشی من");
  await page.getByLabel("عکاس", { exact: true }).fill("Test Agency");
  await page.getByLabel("مجوز عکس").fill("CC0");
  await page.getByLabel("عکس تازه").setInputFiles({ name: "a.png", mimeType: "image/png", buffer: Buffer.from("<svg/>") });
  await save("ذخیره توضیح، عکس و مدل");
  await expect(alert(page)).toContainText("نیست");
  await page.getByLabel("عکس تازه").setInputFiles({ name: "a.png", mimeType: "image/png", buffer: png });
  await save("ذخیره توضیح، عکس و مدل");
  await expect(page.getByText("ذخیره شد.")).toBeVisible();

  const visitor = await (await browser.newContext({ baseURL })).newPage();
  await visitor.goto("/fa/satellites/test-telescope");
  await expect(visitor.getByText("متن آزمایشی من")).toBeVisible();
  await expect(visitor.getByText("عکس: Test Agency")).toBeVisible();
  const picture = visitor.getByRole("img", { name: "عکس Test Telescope" });
  await expect(picture).toBeVisible();
  expect(await picture.evaluate((img: HTMLImageElement) => img.naturalWidth)).toBe(1);
  await visitor.context().close();
});

test("channels and countries come with the site, and an admin's edit shows on the satellite's page", async ({ browser, baseURL }) => {
  await page.goto("/admin/sync");
  await page.getByRole("button", { name: "به‌روزرسانی الان شبکه‌ها و کشورها" }).click();
  await expect(page.getByText("به‌روزرسانی انجام شد.")).toBeVisible();

  const visitor = await (await browser.newContext({ baseURL })).newPage();
  await visitor.goto("/en/satellites/test-sat");
  await expect(visitor.getByRole("heading", { name: /Channels and viewers at/ })).toBeVisible();
  await expect(visitor.getByText("573", { exact: true })).toBeVisible();
  await expect(visitor.getByText("Kanal D", { exact: true })).toBeVisible();

  await page.goto("/admin/coverage/42e");
  await page.getByLabel("شبکه‌های معروف").fill("Test TV | xx1");
  await save();
  await expect(alert(page)).toContainText("شبکه‌های معروف");
  await page.getByLabel("شبکه‌های معروف").fill("Test TV | tr");
  await save();
  await expect(page.getByRole("status")).toHaveText("ذخیره شد.");
  await visitor.goto("/fa/satellites/test-sat");
  await expect(visitor.getByText("Test TV", { exact: true })).toBeVisible();
  await expect(visitor.getByText("Kanal D", { exact: true })).toHaveCount(0);
  await visitor.context().close();
});

test("clearing needs the typed word, empties the site and can be undone", async () => {
  await page.goto("/admin/tools");
  await page.getByLabel("برای تأیید بنویس").fill("بله");
  await page.getByRole("button", { name: "پاک کردن", exact: true }).click();
  await expect(alert(page)).toContainText("پاک کن");
  await page.getByLabel("برای تأیید بنویس").fill("پاک کن");
  await page.getByRole("button", { name: "پاک کردن", exact: true }).click();
  await expect(page.getByText(/مورد پاک شد/)).toBeVisible();
  await page.goto("/admin/satellites");
  await expect(page.getByText("چیزی پیدا نشد.")).toBeVisible();

  await page.goto("/admin/history");
  await page.getByRole("button", { name: "برگرداندن همه" }).first().click();
  await expect(page.getByText(/مورد برگشت/)).toBeVisible();
  await page.goto("/admin/satellites?q=Turksat+4B");
  await expect(page.getByText("1 نتیجه")).toBeVisible();
});

test("five wrong passwords lock the login", async ({ browser, baseURL }) => {
  const other = await (await browser.newContext({ baseURL })).newPage();
  // The fifth is the attempt with the old password, earlier in this file.
  for (let i = 0; i < 4; i++) {
    await signIn(other, `wrong ${i}`);
    await expect(alert(other)).toHaveText("نام کاربری یا رمز عبور درست نیست.");
  }
  await signIn(other, PASSWORD);
  await expect(alert(other)).toContainText("۱۵ دقیقه");
  await other.context().close();
});

test("logging out closes the panel", async () => {
  await page.goto("/admin");
  await page.getByRole("button", { name: "خروج" }).click();
  await expect(page).toHaveURL("/admin/login");
  await page.goto("/admin/history");
  await expect(page).toHaveURL("/admin/login");
});
