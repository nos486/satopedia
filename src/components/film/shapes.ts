import { BoxGeometry, BufferAttribute, CanvasTexture, Color, SRGBColorSpace, type BufferGeometry } from "three";

/** Gives every point of a shape one colour, or a darker one at its foot, as if it stood in its own shade. */
export function paint(geometry: BufferGeometry, color: string | Color, foot = 1): BufferGeometry {
  const { r, g, b } = new Color(color);
  const position = geometry.getAttribute("position");
  geometry.computeBoundingBox();
  const { min, max } = geometry.boundingBox!;
  const colors = new Float32Array(position.count * 3);
  for (let i = 0; i < position.count; i++) {
    const shade = foot + (1 - foot) * Math.min(1, (position.getY(i) - min.y) / (max.y - min.y || 1));
    colors.set([r * shade, g * shade, b * shade], i * 3);
  }
  return geometry.setAttribute("color", new BufferAttribute(colors, 3));
}

/** A painted box, given by its size and the middle of its foot. */
export const box = (
  [width, height, depth]: [number, number, number],
  [x, y, z]: [number, number, number],
  color: string | Color,
  foot = 1,
) => paint(new BoxGeometry(width, height, depth).translate(x, y + height / 2, z), color, foot);

/** A texture drawn in the browser. */
export function pictureOf(width: number, height: number, draw: (context: CanvasRenderingContext2D) => void) {
  const canvas = document.createElement("canvas");
  [canvas.width, canvas.height] = [width, height];
  draw(canvas.getContext("2d")!);
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  return texture;
}
