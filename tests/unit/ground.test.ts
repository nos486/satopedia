import { deflateSync } from "node:zlib";
import { describe, expect, it } from "vitest";
import { createDirector, type Exploring } from "@/components/film/director";
import { altitudeKm, setStage, spotOnBelt } from "@/components/film/shots";
import { HEIGHT_SIZE, heightAt, readHeights, readPng, slopesOf } from "@/lib/heights";
import { childrenOf, chooseTiles, placeInTile, shareOf, tileAt, tileKey, within, type TileId } from "@/lib/tiles";

const TEHRAN = { lat: 35.6892, lon: 51.389 };

describe("map tiles", () => {
  it("finds the tile of a place, and the place in the tile", () => {
    expect(tileAt(TEHRAN.lat, TEHRAN.lon, 10)).toEqual({ z: 10, x: 658, y: 403 });
    const { across, down } = shareOf({ z: 10, x: 658, y: 403 }, TEHRAN.lat, TEHRAN.lon);
    const back = placeInTile({ z: 10, x: 658, y: 403 }, across, down);
    expect(back.lat).toBeCloseTo(TEHRAN.lat, 8);
    expect(back.lon).toBeCloseTo(TEHRAN.lon, 8);
    expect(tileAt(0, 180, 3).x).toBe(0);
  });

  it("knows the part of a coarser tile that a tile covers", () => {
    expect(within({ z: 10, x: 658, y: 403 }, 2)).toEqual({ tile: { z: 8, x: 164, y: 100 }, scale: 0.25, across: 0.5, down: 0.75 });
  });

  const root = { z: 2, x: 2, y: 1 };
  const all = () => ({ isSeen: true, isCoarse: true });

  it("keeps the coarse tile until all of its parts are ready", () => {
    const parts = childrenOf(root);
    const ready = new Set([root, ...parts.slice(1)].map(tileKey));
    const isReady = (tile: TileId) => ready.has(tileKey(tile));
    const before = chooseTiles(root, 3, all, isReady);
    expect(before.drawn).toEqual([root]);
    expect(before.wanted).toEqual([root, ...parts]);
    ready.add(tileKey(parts[0]!));
    expect(chooseTiles(root, 3, all, isReady).drawn).toEqual(parts);
  });

  it("does not wait for parts that are out of the picture", () => {
    const [hidden, ...seen] = childrenOf(root);
    const sight = (tile: TileId) => ({ isSeen: tileKey(tile) !== tileKey(hidden!), isCoarse: true });
    const { drawn, wanted } = chooseTiles(root, 3, sight, (tile) => tileKey(tile) !== tileKey(hidden!));
    expect(drawn).toEqual(seen);
    expect(wanted).not.toContainEqual(hidden);
  });
});

/** A PNG in which row after row uses another of the five filters. */
function png(width: number, height: number, colorOf: (x: number, y: number) => number[]) {
  const row = width * 3;
  const pixels = Uint8Array.from({ length: row * height }, (_, i) => colorOf(Math.floor((i % row) / 3), Math.floor(i / row))[i % 3]!);
  const raw = new Uint8Array((row + 1) * height);
  for (let y = 0; y < height; y++) {
    const filter = y % 5;
    raw[y * (row + 1)] = filter;
    for (let i = 0; i < row; i++) {
      const at = y * row + i;
      const a = i >= 3 ? pixels[at - 3]! : 0;
      const b = y > 0 ? pixels[at - row]! : 0;
      const c = i >= 3 && y > 0 ? pixels[at - row - 3]! : 0;
      const [pa, pb, pc] = [Math.abs(b - c), Math.abs(a - c), Math.abs(a + b - 2 * c)];
      const paeth = pa <= pb && pa <= pc ? a : pb <= pc ? b : c;
      raw[y * (row + 1) + 1 + i] = pixels[at]! - [0, a, b, (a + b) >> 1, paeth][filter]!;
    }
  }
  const chunk = (name: string, data: Uint8Array) => {
    const out = Buffer.alloc(data.length + 12);
    out.writeUInt32BE(data.length);
    out.write(name, 4, "latin1");
    out.set(data, 8);
    return out;
  };
  const head = Buffer.alloc(13);
  head.writeUInt32BE(width);
  head.writeUInt32BE(height, 4);
  head.set([8, 2, 0, 0, 0], 8);
  const packed = deflateSync(raw);
  const signature = Uint8Array.from([137, 80, 78, 71, 13, 10, 26, 10]);
  const file = Buffer.concat([signature, chunk("IHDR", head), chunk("IDAT", packed.subarray(0, 40)), chunk("IDAT", packed.subarray(40)), chunk("IEND", new Uint8Array())]);
  return { file: Uint8Array.from(file).buffer, pixels };
}

describe("heights", () => {
  it("reads a PNG with every filter", async () => {
    const { file, pixels } = png(37, 23, (x, y) => [(x * y * 7) % 256, (x * 31 + y) % 256, (x * x + y * 5) % 256]);
    expect((await readPng(file)).pixels).toEqual(pixels);
    await expect(readPng(new ArrayBuffer(10))).rejects.toThrow();
  });

  it("turns the colours into metres, with the sea at zero", async () => {
    // 100 metres for each pixel to the east, from 1000 below the sea.
    const { file } = png(HEIGHT_SIZE, HEIGHT_SIZE, (x) => {
      const value = 32768 - 1000 + x * 100;
      return [value >> 8, value & 255, 0];
    });
    const heights = await readHeights(file);
    expect(heights[0]).toBe(0);
    expect(heights[110]).toBe(10000);
    expect(heightAt(heights, 111 / HEIGHT_SIZE, 0.5)).toBeCloseTo(10050, 3);
    const slopes = slopesOf(heights, 400);
    // One quarter up to the east, whose root is a half, and level to the south.
    expect([slopes[(HEIGHT_SIZE * 9 + 200) * 2], slopes[(HEIGHT_SIZE * 9 + 200) * 2 + 1]]).toEqual([192, 128]);
  });
});

describe("coming down to the ground", () => {
  const stage = setStage(TEHRAN, [42]);
  const goal: Exploring = { place: TEHRAN, satellite: null, isClose: false, reach: null, isUp: false, isBeltShown: true, rings: [], offset: { x: 0, y: 0 } };
  const start = (more: Partial<Exploring> = {}) => {
    const director = createDirector();
    director.restage(stage);
    director.explore({ ...goal, ...more }, true);
    director.advance(0, false, 1.8, true);
    const settle = () => director.advance(0.1, false, 1.8, true).frame;
    return { director, settle };
  };

  it.each([null, 3])("ends over the city, above every mountain, and leaves again", (reach) => {
    const { director, settle } = start({ reach });
    const far = altitudeKm(settle().view.eye);
    for (let i = 0; i < 40; i++) director.zoom(0.7);
    const { view, show } = settle();
    expect(altitudeKm(view.eye)).toBeGreaterThan(10);
    expect(altitudeKm(view.eye)).toBeLessThan(40);
    expect(view.focus.length() * 6378).toBeLessThan(5);
    expect([show.ground, show.dusk]).toEqual([1, 0]);
    // No steps are lost at the end of the way.
    director.zoom(2);
    expect(altitudeKm(settle().view.eye)).toBeGreaterThan(25);
    for (let i = 0; i < 40; i++) director.zoom(1.5);
    expect(altitudeKm(settle().view.eye)).toBeGreaterThan(far);
  });

  it("goes to the place under the mouse", () => {
    const { director, settle } = start();
    for (let i = 0; i < 40; i++) director.zoom(0.7, { lat: -33.87, lon: 151.21 });
    const { focus } = settle().view;
    const at = stage.toGlobe(focus);
    expect((Math.asin(at.y) * 180) / Math.PI).toBeCloseTo(-33.87, 1);
    expect((Math.atan2(-at.z, at.x) * 180) / Math.PI).toBeCloseTo(151.21, 1);
  });

  it("turns more slowly near the ground, and leaves a chosen satellite as it was", () => {
    const near = start();
    for (let i = 0; i < 40; i++) near.director.zoom(0.7);
    const before = near.settle().view.focus.clone();
    near.director.turn(0.1, 0);
    expect(near.settle().view.focus.distanceTo(before) * 6378).toBeLessThan(2);

    const close = start({ satellite: spotOnBelt(42), isClose: true });
    const from = close.settle().view;
    const distance = from.eye.distanceTo(from.focus);
    for (let i = 0; i < 40; i++) close.director.zoom(0.7);
    const to = close.settle().view;
    expect(to.eye.distanceTo(to.focus) / distance).toBeCloseTo(0.18, 5);
  });
});
