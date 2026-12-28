/**
 * Draws public/film/*.webp, the still pictures of the film on the home page. They are its first picture
 * while it loads, and all of it for visitors without WebGL or with reduced motion.
 *
 *     node scripts/assets/build-film-stills.mjs
 *
 * Run it again after a change in src/components/film. Needs the browser of the end-to-end tests.
 */
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { chromium } from "@playwright/test";
import { build } from "esbuild";

const root = path.resolve(import.meta.dirname, "../..");
const sizes = { wide: [1600, 800], tall: [780, 1200] };
// Orbital positions of the backdrop, roughly as crowded as the real belt.
const positions = [-127, -119, -111, -101, -91, -77, -61, -45, -30, -15, -5, 3, 7, 13, 16, 19.2, 23.5, 28.2, 36, 42, 46, 52.5, 57, 62, 68.5, 75, 83, 88, 93.5, 100.5, 108, 116, 122, 128, 134, 140];

const { outputFiles } = await build({
  stdin: {
    contents: `
      import { WebGLRenderer } from "three";
      import { CHAPTER_STILL } from "@/components/film/chapters";
      import { filmFrame } from "@/components/film/director";
      import { createFilm } from "@/components/film/film";
      import { setStage } from "@/components/film/shots";
      window.still = async (chapter, width, height) => {
        const renderer = new WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
        renderer.setPixelRatio(1.5);
        const positions = ${JSON.stringify(positions)};
        const stage = setStage(null, positions);
        const time = CHAPTER_STILL[chapter];
        const frame = filmFrame(stage, width / height, time);
        const film = createFilm();
        film.setFleet(positions.map((position) => ({ position, count: 1, isUp: true })));
        film.aim(stage, null, false);
        await film.load(true, 4);
        // The picture of the Earth fades in over a few frames, which can be small.
        renderer.setSize(8, 8);
        for (let i = 0; i < 30; i++) film.draw(renderer, frame, time);
        renderer.setSize(width / 1.5, height / 1.5);
        film.draw(renderer, frame, time);
        return renderer.domElement.toDataURL("image/webp", 0.78).split(",")[1];
      };`,
    resolveDir: root,
    loader: "ts",
  },
  alias: { "@": path.join(root, "src") },
  bundle: true,
  write: false,
});

const browser = await chromium.launch({ args: ["--enable-unsafe-swiftshader"] });
const page = await browser.newPage();
await page.route("**/*", (route) => {
  const { pathname } = new URL(route.request().url());
  return pathname === "/"
    ? route.fulfill({ contentType: "text/html", body: "<!doctype html>" })
    : route.fulfill({ body: readFileSync(path.join(root, "public", pathname)) });
});
await page.goto("http://film.test/");
await page.addScriptTag({ content: outputFiles[0].text });
mkdirSync(path.join(root, "public/film"), { recursive: true });
for (const chapter of ["home", "orbit", "signal"]) {
  for (const [shape, [width, height]] of Object.entries(sizes)) {
    const picture = await page.evaluate(([c, w, h]) => window.still(c, w, h), [chapter, width, height]);
    writeFileSync(path.join(root, `public/film/${chapter}-${shape}.webp`), Buffer.from(picture, "base64"));
  }
}
await browser.close();
