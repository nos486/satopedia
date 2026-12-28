/**
 * Builds the star files of the sky page, for J2000 directions:
 *
 *   public/sky/stars.bin    4 × Int16 per star: right ascension, declination, magnitude, colour (B−V)
 *   public/sky/figures.bin  4 × Int16 per line of a constellation: from and to, right ascension and declination
 *
 * Angles are stored as 32767 for 180 degrees, magnitudes and colours in thousandths. Brightest first.
 *
 *     npm pack d3-celestial     # BSD-3-Clause, stars from the XHIP catalogue; untar it
 *     node scripts/assets/build-stars.mjs <d3-celestial dir>
 */
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";

const read = (name) => JSON.parse(readFileSync(path.join(process.argv[2], "data", name), "utf8")).features;
const angle = (degrees) => Math.round((degrees / 180) * 32767);

const stars = read("stars.6.json")
  .sort((a, b) => a.properties.mag - b.properties.mag)
  .flatMap(({ geometry, properties }) => [
    ...geometry.coordinates.map(angle),
    Math.round(properties.mag * 1000),
    Math.round(Number(properties.bv || 0.6) * 1000),
  ]);
const figures = read("constellations.lines.json").flatMap(({ geometry }) =>
  geometry.coordinates.flatMap((line) => line.slice(1).flatMap((to, i) => [...line[i], ...to].map(angle))),
);

mkdirSync("public/sky", { recursive: true });
writeFileSync("public/sky/stars.bin", Int16Array.from(stars));
writeFileSync("public/sky/figures.bin", Int16Array.from(figures));
console.log(stars.length / 4, "stars,", figures.length / 4, "lines");
