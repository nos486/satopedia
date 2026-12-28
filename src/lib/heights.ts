/** Pixels along one side of a height tile. */
export const HEIGHT_SIZE = 256;

/**
 * Reads the pixels of a PNG of 8 bit colours. A canvas could do it too, but some browsers change what a page
 * reads from a canvas a little, to protect their users from being recognised, and here a little is 256 metres.
 */
export async function readPng(file: ArrayBuffer): Promise<{ width: number; height: number; channels: number; pixels: Uint8Array }> {
  const view = new DataView(file);
  if (file.byteLength < 33 || view.getUint32(0) !== 0x89504e47) throw new Error("Not a PNG");
  const [width, height] = [view.getUint32(16), view.getUint32(20)];
  const channels = { 2: 3, 6: 4 }[view.getUint8(25)];
  if (view.getUint8(24) !== 8 || !channels || view.getUint8(28) !== 0) throw new Error("Unexpected kind of PNG");

  const parts: Uint8Array<ArrayBuffer>[] = [];
  for (let at = 8; at + 12 <= file.byteLength; ) {
    const length = view.getUint32(at);
    if (view.getUint32(at + 4) === 0x49444154) parts.push(new Uint8Array(file, at + 8, length));
    at += length + 12;
  }
  const unpacked = new Blob(parts).stream().pipeThrough(new DecompressionStream("deflate"));
  const data = new Uint8Array(await new Response(unpacked).arrayBuffer());

  const row = width * channels;
  if (data.length < (row + 1) * height) throw new Error("The PNG is cut off");
  const pixels = new Uint8Array(row * height);
  for (let y = 0; y < height; y++) {
    const filter = data[y * (row + 1)]!;
    for (let i = 0; i < row; i++) {
      const at = y * row + i;
      const left = i >= channels ? pixels[at - channels]! : 0;
      const above = y > 0 ? pixels[at - row]! : 0;
      const corner = y > 0 && i >= channels ? pixels[at - row - channels]! : 0;
      let guess = 0;
      if (filter === 1) guess = left;
      else if (filter === 2) guess = above;
      else if (filter === 3) guess = (left + above) >> 1;
      else if (filter === 4) {
        const [a, b, c] = [Math.abs(above - corner), Math.abs(left - corner), Math.abs(left + above - 2 * corner)];
        guess = a <= b && a <= c ? left : b <= c ? above : corner;
      }
      pixels[at] = data[y * (row + 1) + 1 + i]! + guess;
    }
  }
  return { width, height, channels, pixels };
}

/** Metres above the sea, from the "terrarium" colours. The sea floor counts as the surface of the water. */
export async function readHeights(file: ArrayBuffer): Promise<Float32Array> {
  const { width, height, channels, pixels } = await readPng(file);
  if (width !== HEIGHT_SIZE || height !== HEIGHT_SIZE) throw new Error("Unexpected size of a height tile");
  return Float32Array.from({ length: width * height }, (_, i) => {
    const at = i * channels;
    return Math.max(0, pixels[at]! * 256 + pixels[at + 1]! + pixels[at + 2]! / 256 - 32768);
  });
}

/** The height at a point of the tile, given in shares of its sides, between the pixels around it. */
export function heightAt(heights: Float32Array, across: number, down: number): number {
  const last = HEIGHT_SIZE - 1;
  const x = Math.min(last, Math.max(0, across * HEIGHT_SIZE - 0.5));
  const y = Math.min(last, Math.max(0, down * HEIGHT_SIZE - 0.5));
  const [i, j] = [Math.min(last - 1, Math.floor(x)), Math.min(last - 1, Math.floor(y))];
  const at = (a: number, b: number) => heights[b * HEIGHT_SIZE + a]!;
  const top = at(i, j) * (1 - x + i) + at(i + 1, j) * (x - i);
  const bottom = at(i, j + 1) * (1 - x + i) + at(i + 1, j + 1) * (x - i);
  return top * (1 - y + j) + bottom * (y - j);
}

/**
 * How steeply the ground rises to the east and to the south at every pixel, as two bytes with 128 for level
 * ground. The root keeps gentle slopes apart. `pixel` is the size of one in metres.
 */
export function slopesOf(heights: Float32Array, pixel: number): Uint8Array<ArrayBuffer> {
  const slopes = new Uint8Array(HEIGHT_SIZE * HEIGHT_SIZE * 2);
  const last = HEIGHT_SIZE - 1;
  const pack = (rise: number) => Math.round(128 + 127 * Math.sign(rise) * Math.sqrt(Math.min(1, Math.abs(rise))));
  for (let y = 0; y <= last; y++) {
    for (let x = 0; x <= last; x++) {
      const [west, east] = [Math.max(0, x - 1), Math.min(last, x + 1)];
      const [north, south] = [Math.max(0, y - 1), Math.min(last, y + 1)];
      const at = (y * HEIGHT_SIZE + x) * 2;
      slopes[at] = pack((heights[y * HEIGHT_SIZE + east]! - heights[y * HEIGHT_SIZE + west]!) / ((east - west) * pixel));
      slopes[at + 1] = pack((heights[south * HEIGHT_SIZE + x]! - heights[north * HEIGHT_SIZE + x]!) / ((south - north) * pixel));
    }
  }
  return slopes;
}
