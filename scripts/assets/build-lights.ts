/**
 * Builds public/earth/lights.bin, the city lights of the film on the home page: latitude and longitude
 * of the largest places in src/data/cities.json, in hundredths of a degree, largest first.
 *
 *     node scripts/assets/build-lights.ts
 */
import { readFileSync, writeFileSync } from "node:fs";

const COUNT = 5000;
const cities = JSON.parse(readFileSync("src/data/cities.json", "utf8")) as [string, string, string, number, number][];
const lights = Int16Array.from(cities.slice(0, COUNT).flatMap(([, , , lat, lon]) => [lat * 100, lon * 100]));
writeFileSync("public/earth/lights.bin", lights);
