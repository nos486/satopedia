import {
  BoxGeometry,
  BufferAttribute,
  BufferGeometry,
  Color,
  CylinderGeometry,
  DataTexture,
  DoubleSide,
  Euler,
  ExtrudeGeometry,
  Group,
  LatheGeometry,
  LinearFilter,
  LinearMipmapLinearFilter,
  MathUtils,
  Matrix4,
  Mesh,
  MeshBasicMaterial,
  MeshLambertMaterial,
  MeshPhongMaterial,
  Quaternion,
  RepeatWrapping,
  Shape,
  ShapeUtils,
  SphereGeometry,
  SRGBColorSpace,
  TorusGeometry,
  Vector2,
  Vector3,
  type Material,
} from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";

export type V3 = [number, number, number];
export type V2 = [number, number];

/**
 * What a surface is made of. `foil` is crinkled insulation, `cells` a solar panel, `goldCells` one
 * on a thin amber blanket, `mesh` the thin net of a
 * large antenna, and `lights` glows by itself.
 */
export type Finish = "matte" | "metal" | "foil" | "cells" | "goldCells" | "mesh" | "lights";

type Options = {
  finish?: Finish;
  /** Brightness at the lowest point, as if the shape stood in its own shade. */
  foot?: number;
};

const UP = new Vector3(0, 1, 0);

/** The same row of numbers between 0 and 1 every time, so that a model never changes between visits. */
export function dice(seed: number): () => number {
  let state = seed;
  return () => {
    state = (state * 1664525 + 1013904223) % 4294967296;
    return state / 4294967296;
  };
}

/** Points of a regular polygon in the ground plane. With `turn` 0 and an even number, a corner points to +x. */
export const polygon = (corners: number, radius: number, turn = 0): V2[] =>
  Array.from({ length: corners }, (_, i) => {
    const angle = ((i + turn) / corners) * Math.PI * 2;
    return [Math.cos(angle) * radius, Math.sin(angle) * radius];
  });

export const rectangle = (width: number, depth: number): V2[] => [
  [width / 2, depth / 2],
  [-width / 2, depth / 2],
  [-width / 2, -depth / 2],
  [width / 2, -depth / 2],
];

/** Collects painted shapes and joins those of one finish, so that a whole model is only a few draw calls. */
export class Kit {
  private parts = new Map<Finish, BufferGeometry[]>();
  private frame = new Matrix4();

  add(geometry: BufferGeometry, color: string, { finish = "matte", foot = 1 }: Options = {}) {
    const shape = geometry.index ? geometry.toNonIndexed() : geometry;
    const position = shape.getAttribute("position");
    if (!shape.getAttribute("normal")) shape.computeVertexNormals();
    if (!shape.getAttribute("uv")) {
      shape.setAttribute("uv", new BufferAttribute(new Float32Array(position.count * 2), 2));
    }
    shape.computeBoundingBox();
    const { min, max } = shape.boundingBox!;
    const { r, g, b } = new Color(color);
    const colors = new Float32Array(position.count * 3);
    for (let i = 0; i < position.count; i++) {
      const shade = foot + (1 - foot) * Math.min(1, (position.getY(i) - min.y) / (max.y - min.y || 1));
      colors.set([r * shade, g * shade, b * shade], i * 3);
    }
    shape.setAttribute("color", new BufferAttribute(colors, 3));
    shape.applyMatrix4(this.frame);
    const list = this.parts.get(finish);
    if (list) list.push(shape);
    else this.parts.set(finish, [shape]);
  }

  /** Everything added inside `build` is turned, sized and moved together. Angles are in degrees. */
  place({ at = [0, 0, 0], turn = [0, 0, 0], scale = 1 }: { at?: V3; turn?: V3; scale?: number | V3 }, build: () => void) {
    const outer = this.frame;
    const [x, y, z] = turn.map((degrees) => MathUtils.degToRad(degrees)) as V3;
    const size = typeof scale === "number" ? new Vector3(scale, scale, scale) : new Vector3(...scale);
    this.frame = outer
      .clone()
      .multiply(new Matrix4().compose(new Vector3(...at), new Quaternion().setFromEuler(new Euler(x, y, z, "YXZ")), size));
    build();
    this.frame = outer;
  }

  /** Repeats `build` around the vertical axis. */
  around(count: number, build: (index: number) => void, start = 0) {
    for (let i = 0; i < count; i++) this.place({ turn: [0, start + (i * 360) / count, 0] }, () => build(i));
  }

  /** A box given by its middle. */
  box(size: V3, at: V3, color: string, options?: Options) {
    const geometry = new BoxGeometry(...size);
    if (options?.finish === "foil") {
      // The crinkles keep one size on every face.
      const uv = geometry.getAttribute("uv");
      const sides: V2[] = [[size[2], size[1]], [size[2], size[1]], [size[0], size[2]], [size[0], size[2]], [size[0], size[1]], [size[0], size[1]]];
      for (let i = 0; i < 24; i++) {
        const [u, v] = sides[Math.floor(i / 4)]!;
        uv.setXY(i, uv.getX(i) * u * 0.6, uv.getY(i) * v * 0.6);
      }
    }
    this.add(geometry.translate(...at), color, options);
  }

  /** A box that stands on the point given. */
  block(size: V3, [x, y, z]: V3, color: string, options?: Options) {
    this.box(size, [x, y + size[1] / 2, z], color, options);
  }

  /** A rod, pipe or cone from one point to another. */
  tube(from: V3, to: V3, radius: number, color: string, { end = radius, sides = 12, open = false, ...options }: Options & { end?: number; sides?: number; open?: boolean } = {}) {
    const start = new Vector3(...from);
    const path = new Vector3(...to).sub(start);
    const geometry = new CylinderGeometry(end, radius, path.length(), sides, 1, open)
      .translate(0, path.length() / 2, 0)
      .applyQuaternion(new Quaternion().setFromUnitVectors(UP, path.clone().normalize()))
      .translate(...from);
    this.add(geometry, color, options);
  }

  /** A shape turned around a line: pairs of radius and height, starting at `at` and going `toward`. */
  turned(profile: V2[], at: V3, color: string, { toward = [0, 1, 0], sides = 32, ...options }: Options & { toward?: V3; sides?: number } = {}) {
    const geometry = new LatheGeometry(profile.map(([r, h]) => new Vector2(Math.max(r, 1e-4), h)), sides)
      .applyQuaternion(new Quaternion().setFromUnitVectors(UP, new Vector3(...toward).normalize()))
      .translate(...at);
    this.add(geometry, color, options);
  }

  ball(radius: number, at: V3, color: string, { squash = [1, 1, 1], sides = 24, ...options }: Options & { squash?: V3; sides?: number } = {}) {
    this.add(new SphereGeometry(radius, sides, Math.ceil(sides * 0.7)).scale(...squash).translate(...at), color, options);
  }

  ring(radius: number, thickness: number, at: V3, color: string, { toward = [0, 1, 0], arc = 360, sides = 40, ...options }: Options & { toward?: V3; arc?: number; sides?: number } = {}) {
    const geometry = new TorusGeometry(radius, thickness, 8, sides, MathUtils.degToRad(arc))
      .applyQuaternion(new Quaternion().setFromUnitVectors(new Vector3(0, 0, 1), new Vector3(...toward).normalize()))
      .translate(...at);
    this.add(geometry, color, options);
  }

  /** An antenna bowl that opens `toward` a direction, with the feed in front of it when `feed` is given. */
  dish(at: V3, toward: V3, radius: number, color = "#ece8dc", { depth = 0.2, feed = 0, ...options }: Options & { depth?: number; feed?: number } = {}) {
    const profile = Array.from({ length: 11 }, (_, i): V2 => [(i / 10) * radius, (i / 10) ** 2 * radius * depth]);
    const finish = options.finish ?? "metal";
    this.turned(profile, at, color, { toward, sides: 44, ...options, finish });
    if (!feed) return;
    const axis = new Vector3(...toward).normalize();
    const focus = new Vector3(...at).addScaledVector(axis, radius * feed);
    this.tube(focus.toArray(), focus.clone().addScaledVector(axis, radius * 0.14).toArray(), radius * 0.09, "#d5d6d2", { end: radius * 0.14 });
    const across = new Vector3(axis.y, axis.z, axis.x).cross(axis).normalize();
    for (let i = 0; i < 3; i++) {
      const foot = across.clone().applyAxisAngle(axis, (i * Math.PI * 2) / 3);
      const start = new Vector3(...at).addScaledVector(foot, radius * 0.8).addScaledVector(axis, radius * depth * 0.64);
      this.tube(start.toArray(), focus.toArray(), radius * 0.016, "#aeb6b9", { sides: 5 });
    }
  }

  /**
   * A solar panel, flat in the y-z plane: `height` along y, `width` along z. The cells are about `cell` in size. They
   * are drawn on both sides, since a scene may look from either, but a `gold` blanket has a plain back towards +x.
   */
  panel(height: number, width: number, at: V3, { cell = 0.4, color = "#ffffff", back = "#8d949a", thick = 0.05, gold = false }: { cell?: number; color?: string; back?: string; thick?: number; gold?: boolean } = {}) {
    const face = new BoxGeometry(thick, height, width);
    const uv = face.getAttribute("uv");
    for (let i = 0; i < 8; i++) uv.setXY(i, (uv.getX(i) * width) / cell / 4, (uv.getY(i) * height) / cell / 4);
    face.setIndex(Array.from(face.index!.array).slice(gold ? 6 : 0, 12)); // the faces toward +x and -x
    this.add(face.translate(...at), color, { finish: gold ? "goldCells" : "cells" });
    // The frame lies between the two faces, or behind the only one.
    const rest = new BoxGeometry(gold ? thick : thick * 0.4, height * 1.01, width * 1.01).translate(at[0] + (gold ? thick * 0.5 : 0), at[1], at[2]);
    this.add(rest, back, { finish: "metal" });
  }

  /** A flat outline in the x-y plane given a depth along z, centred on it. */
  plate(outline: V2[], depth: number, at: V3, color: string, { holes = [], depthAt, ...options }: Options & { holes?: V2[][]; /** How much deeper or thinner it is at a height. */ depthAt?: (y: number) => number } = {}) {
    const shape = new Shape(outline.map(([x, y]) => new Vector2(x, y)));
    shape.holes.push(...holes.map((hole) => new Shape(hole.map(([x, y]) => new Vector2(x, y)))));
    const geometry = new ExtrudeGeometry(shape, { depth, bevelEnabled: false }).translate(0, 0, -depth / 2);
    if (depthAt) {
      const position = geometry.getAttribute("position");
      for (let i = 0; i < position.count; i++) position.setZ(i, position.getZ(i) * depthAt(position.getY(i)));
      geometry.computeVertexNormals();
    }
    geometry.translate(...at);
    this.add(geometry, color, options);
  }

  /** A solid whose level cuts are given from the bottom up, all with the same number of points. */
  loft(levels: [height: number, outline: V2[]][], color: string, { at = [0, 0, 0], ...options }: Options & { at?: V3 } = {}) {
    const corners: number[] = [];
    const put = (level: number, i: number) => {
      const [height, outline] = levels[level]!;
      const [x, z] = outline[i % outline.length]!;
      corners.push(x + at[0], height + at[1], z + at[2]);
    };
    const count = levels[0]![1].length;
    for (let level = 0; level + 1 < levels.length; level++) {
      for (let i = 0; i < count; i++) {
        put(level, i); put(level + 1, i); put(level, i + 1);
        put(level + 1, i); put(level + 1, i + 1); put(level, i + 1);
      }
    }
    for (const level of [0, levels.length - 1]) {
      const outline = levels[level]![1].map(([x, z]) => new Vector2(x, z));
      for (const face of ShapeUtils.triangulateShape(outline, [])) {
        for (const i of level === 0 ? face : face.toReversed()) put(level, i);
      }
    }
    const geometry = new BufferGeometry().setAttribute("position", new BufferAttribute(new Float32Array(corners), 3));
    this.add(geometry, color, options);
  }

  /** Triangles given point by point, for a surface that no other shape makes. */
  sheet(points: V3[], color: string, options?: Options) {
    this.add(new BufferGeometry().setAttribute("position", new BufferAttribute(new Float32Array(points.flat()), 3)), color, options);
  }

  /** Lit windows on an upright wall: `at` is its middle and `facing` the turn around the vertical, 0 looking to +z. */
  windows(width: number, height: number, columns: number, rows: number, at: V3, { facing = 0, share = 0.5, color = "#ffc873", seed = 7, fill = 0.55 }: { facing?: number; share?: number; color?: string; seed?: number; fill?: number } = {}) {
    const next = dice(seed + columns * 31 + rows);
    this.place({ at, turn: [0, facing, 0] }, () => {
      for (let i = 0; i < columns; i++) {
        for (let j = 0; j < rows; j++) {
          if (next() > share) continue;
          const [w, h] = [width / columns, height / rows];
          this.add(quad(w * fill, h * fill).translate((i + 0.5) * w - width / 2, (j + 0.5) * h - height / 2, 0), color, { finish: "lights" });
        }
      }
    });
  }

  /** The joined model. Its shapes and materials belong to the caller, who may dispose of them. */
  build(): Group {
    const group = new Group();
    for (const [finish, parts] of this.parts) {
      const mesh = new Mesh(mergeGeometries(parts), MATERIALS[finish]());
      mesh.name = finish;
      group.add(mesh);
    }
    return group;
  }
}

function quad(width: number, height: number): BufferGeometry {
  const [x, y] = [width / 2, height / 2];
  return new BufferGeometry().setAttribute(
    "position",
    new BufferAttribute(new Float32Array([-x, -y, 0, x, -y, 0, x, y, 0, -x, -y, 0, x, y, 0, -x, y, 0]), 3),
  );
}

const painted = { vertexColors: true, side: DoubleSide } as const;

const MATERIALS: Record<Finish, () => Material> = {
  matte: () => new MeshLambertMaterial(painted),
  metal: () => new MeshPhongMaterial({ ...painted, shininess: 40, specular: "#5a5a55" }),
  foil: () => new MeshPhongMaterial({ ...painted, shininess: 55, specular: "#8a744a", bumpMap: crinkles(), bumpScale: 5 }),
  cells: () => panelMaterial([24, 48, 98], [150, 164, 178], "#6f8fae"),
  goldCells: () => panelMaterial([134, 84, 44], [206, 160, 104], "#a5804e"),
  mesh: () => new MeshPhongMaterial({ ...painted, transparent: true, opacity: 0.55, depthWrite: false, shininess: 60, specular: "#9a8350" }),
  lights: () => new MeshBasicMaterial(painted),
};

function panelMaterial(cell: V3, line: V3, specular: string): Material {
  const map = cells(cell, line);
  // A little of its own light, or a panel turned away from the lamp would be a black hole.
  return new MeshPhongMaterial({ ...painted, map, emissive: "#ffffff", emissiveMap: map, emissiveIntensity: 0.18, shininess: 80, specular });
}

function picture(size: number, draw: (x: number, y: number) => V3): DataTexture {
  const data = new Uint8Array(size * size * 4);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) data.set([...draw(x, y), 255], (y * size + x) * 4);
  }
  const texture = new DataTexture(data, size, size);
  texture.wrapS = texture.wrapT = RepeatWrapping;
  texture.magFilter = LinearFilter;
  texture.minFilter = LinearMipmapLinearFilter;
  texture.generateMipmaps = true;
  texture.anisotropy = 4;
  texture.needsUpdate = true;
  return texture;
}

/** Four by four solar cells with their fine silver lines. */
function cells(cell: V3, line: V3): DataTexture {
  const texture = picture(128, (x, y) => {
    const [column, row] = [x >> 5, y >> 5];
    const [u, v] = [x & 31, y & 31];
    if (u < 1 || v < 1) return line;
    if (u === 10 || u === 21) return cell.map((v, i) => (v * 2 + line[i]!) / 3) as V3;
    const shade = 1 + ((column * 3 + row * 5) % 4) * 0.07;
    return cell.map((v) => v * shade) as V3;
  });
  texture.colorSpace = SRGBColorSpace;
  return texture;
}

/** Flat facets of random height and tilt, like insulation that was wrapped by hand. */
function crinkles(): DataTexture {
  const size = 128;
  const next = dice(41);
  const folds = Array.from({ length: 70 }, () => ({ x: next() * size, y: next() * size, level: next(), dx: next() - 0.5, dy: next() - 0.5 }));
  const wrap = (d: number) => d - size * Math.round(d / size);
  return picture(size, (x, y) => {
    let [nearest, height] = [Infinity, 0];
    for (const fold of folds) {
      const [dx, dy] = [wrap(x - fold.x), wrap(y - fold.y)];
      const distance = dx * dx + dy * dy;
      if (distance < nearest) [nearest, height] = [distance, 0.5 + (fold.level - 0.5) * 0.4 + (dx * fold.dx + dy * fold.dy) * 0.045];
    }
    const value = Math.max(0, Math.min(255, height * 255));
    return [value, value, value];
  });
}
