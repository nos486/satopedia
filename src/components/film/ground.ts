import {
  BufferAttribute,
  BufferGeometry,
  ClampToEdgeWrapping,
  DataTexture,
  Frustum,
  Group,
  LinearFilter,
  LinearMipmapLinearFilter,
  MathUtils,
  Matrix4,
  Mesh,
  RGFormat,
  ShaderMaterial,
  Sphere,
  SRGBColorSpace,
  Texture,
  Vector3,
  Vector4,
  type IUniform,
  type PerspectiveCamera,
} from "three";
import { HEIGHT_SIZE, heightAt, readHeights, slopesOf } from "@/lib/heights";
import { chooseTiles, placeInTile, shareOf, tileAt, tileKey, within, type TileId } from "@/lib/tiles";
import { onGlobe } from "../globe/geometry";
import { METRE } from "./shots";
import { AIR } from "./sky";

/*
 * The ground from close by: satellite pictures over real heights, in more detail the closer the camera is.
 * They come straight from their public servers, which thereby learn what part of the Earth is looked at. So
 * they are asked for sharp ones only where the visitor zooms in. On the way down to the visitor's own city, and for
 * it, the level stays so coarse that they learn the region and not the city.
 */

/** Sentinel-2 cloudless 2016 by EOX, CC BY 4.0. The later years are not free for every use. Up to 10 m a pixel. */
const pictureUrl = ({ z, x, y }: TileId) => `https://tiles.maps.eox.at/wmts/1.0.0/s2cloudless_3857/default/g/${z}/${y}/${x}.jpg`;
/** Terrain Tiles, an open data set on AWS. */
const heightUrl = ({ z, x, y }: TileId) => `https://s3.amazonaws.com/elevation-tiles-prod/terrarium/${z}/${x}/${y}.png`;

const ROOT_LEVEL = 2;
/** One height tile serves the pictures two levels deeper, which need no more than a quarter of its pixels. */
const HEIGHTS_UP = 2;
/** From farther away no mountain can be told from level ground. */
const HEIGHTS_FROM = 5;
const PICTURE_SIZE = 256;
/** Pixels of the screen that one of a picture may cover before a sharper one is wanted. */
const COARSE = 1.4;
const SEGMENTS = 32;
/** Higher than any mountain, in Earth radii. */
const PEAK = 0.0015;
const AT_ONCE = 10;
/** Tiles that stay in memory although they are out of sight. */
const KEPT = 220;
/** Milliseconds: the change to a sharper picture, and the wait before a failed download is tried again. */
const SHARPENING = 350;
const PATIENCE = 30_000;

type Heights = { metres: Float32Array; slopes: DataTexture } | null;
type Tile = {
  id: TileId;
  /** Middle and radius on the axes of the globe, with room for mountains. */
  bounds: Sphere;
  picture: Texture | null;
  mesh: Mesh<BufferGeometry, ShaderMaterial> | null;
  state: "new" | "loading" | "ready";
  /** When a part of it that failed may be tried again. */
  retryAt: number;
  shownAt: number;
  usedAt: number;
};

const vertexShader = `
  attribute vec2 onEarth;
  uniform vec4 uSlopesPart;
  uniform vec4 uBeforePart;
  varying vec2 vUv;
  varying vec2 vOnEarth;
  varying vec2 vOnSlopes;
  varying vec2 vOnBefore;
  varying vec3 vAt;
  void main() {
    vUv = uv;
    vOnEarth = onEarth;
    vOnSlopes = uv * uSlopesPart.z + uSlopesPart.xy;
    vOnBefore = uv * uBeforePart.z + uBeforePart.xy;
    vAt = (modelMatrix * vec4(position, 1.0)).xyz;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }`;

const fragmentShader = `
  uniform vec3 uEye;
  uniform vec3 uSun;
  uniform sampler2D uEarth;
  uniform float uHasEarth;
  uniform sampler2D uPicture;
  uniform float uHasPicture;
  uniform sampler2D uBefore;
  uniform float uHasBefore;
  uniform float uSharp;
  uniform sampler2D uSlopes;
  uniform float uHasSlopes;
  uniform float uShown;
  varying vec2 vUv;
  varying vec2 vOnEarth;
  varying vec2 vOnSlopes;
  varying vec2 vOnBefore;
  varying vec3 vAt;
  ${AIR}
  // From the north-west and halfway up, as on every map with shaded mountains.
  const vec3 LAMP = vec3(-0.5, 0.5, 0.7071);
  void main() {
    vec3 plain = mix(vec3(0.030, 0.038, 0.042), texture2D(uEarth, vOnEarth).rgb, uHasEarth);
    vec3 ground = uHasPicture > 0.5 ? texture2D(uPicture, vUv).rgb * 1.15 : plain;
    vec3 before = uHasBefore > 0.5 ? texture2D(uBefore, vOnBefore).rgb * 1.15 : plain;
    ground = mix(before, ground, uSharp);
    if (uHasSlopes > 0.5) {
      vec2 rise = (texture2D(uSlopes, vOnSlopes).rg * 255.0 - 128.0) / 127.0;
      rise *= abs(rise);
      // The pictures have shadows of their own, so they need less.
      float shade = max(dot(normalize(vec3(-rise.x, rise.y, 1.0)), LAMP), 0.0) / LAMP.z;
      ground *= mix(1.0, shade, uHasPicture > 0.5 ? 0.45 : 0.85);
    }
    vec3 way = vAt - uEye;
    float t = length(way);
    float sunHeight = dot(normalize(vAt + vec3(0.0, 1.0, 0.0)), uSun);
    vec3 color = throughAir(ground * mix(sunlight(sunHeight), DAYLIGHT, uDay), t, daySun(sunHeight), dot(way / t, uSun));
    gl_FragColor = vec4(max(color, 0.0), uShown);
    #include <colorspace_fragment>
  }`;

function boundsOf(id: TileId): Sphere {
  const { lat, lon } = placeInTile(id, 0.5, 0.5);
  const center = onGlobe(lat, lon);
  let radius = 0;
  for (const across of [0, 0.5, 1]) {
    for (const down of [0, 0.5, 1]) {
      const at = placeInTile(id, across, down);
      radius = Math.max(radius, onGlobe(at.lat, at.lon).distanceTo(center));
    }
  }
  return new Sphere(center, radius + PEAK);
}

/** A square piece of the globe with its mountains, around the middle of the tile so that no digits are lost. */
function pieceOf(id: TileId, center: Vector3, heights: Heights, home: Home | null): BufferGeometry {
  const part = within(id, Math.min(HEIGHTS_UP, id.z));
  const count = SEGMENTS + 1;
  // One more row all around hangs down, and hides the gaps beside a coarser neighbour.
  const side = count + 2;
  const skirt = 0.0004 + (2 * Math.PI) / 2 ** id.z / SEGMENTS;
  const [at, uv, onEarth] = [new Float32Array(side * side * 3), new Float32Array(side * side * 2), new Float32Array(side * side * 2)];
  const index: number[] = [];
  for (let row = 0; row < side; row++) {
    for (let column = 0; column < side; column++) {
      const [across, down] = [column, row].map((n) => MathUtils.clamp(n - 1, 0, SEGMENTS) / SEGMENTS) as [number, number];
      const isSkirt = row === 0 || column === 0 || row === side - 1 || column === side - 1;
      const { lat, lon } = placeInTile(id, across, down);
      const metres = heights ? heightAt(heights.metres, part.across + across * part.scale, part.down + down * part.scale) : 0;
      const i = row * side + column;
      const point = onGlobe(lat, lon, 1 + (home ? home.lower(lat, lon, metres) : metres) * METRE - (isSkirt ? skirt : 0)).sub(center);
      at.set([point.x, point.y, point.z], i * 3);
      uv.set([across, down], i * 2);
      onEarth.set([lon / 360 + 0.5, lat / 180 + 0.5], i * 2);
      if (row < side - 1 && column < side - 1) index.push(i, i + side, i + 1, i + 1, i + side, i + side + 1);
    }
  }
  return new BufferGeometry()
    .setAttribute("position", new BufferAttribute(at, 3))
    .setAttribute("uv", new BufferAttribute(uv, 2))
    .setAttribute("onEarth", new BufferAttribute(onEarth, 2))
    .setIndex(index);
}

type Home = { lat: number; lon: number; lower: (lat: number, lon: number, metres: number) => number };

/**
 * The houses of the city stand on a round Earth without mountains. So the ground around it comes down by the
 * height of the city, less and less with the distance, and loses its hills where the houses are.
 */
function homeAt({ lat, lon }: { lat: number; lon: number }, height: number): Home {
  const middle = onGlobe(lat, lon);
  const kilometres = 1000 * METRE;
  return {
    lat,
    lon,
    lower(atLat, atLon, metres) {
      const away = onGlobe(atLat, atLon).distanceTo(middle) / kilometres;
      if (away > 400) return metres;
      return Math.max(0, metres - height * (1 - MathUtils.smoothstep(away, 20, 400))) * MathUtils.smoothstep(away, 1, 6);
    },
  };
}

async function download(url: string, signal: AbortSignal): Promise<Response> {
  // The servers get the name of this site, but not the address of the page.
  const response = await fetch(url, { signal, credentials: "omit", referrerPolicy: "strict-origin" });
  if (!response.ok) throw new Error(`${response.status} for ${url}`);
  return response;
}

/** `shared` are the uniforms of the sky, so that the air over both is the same. */
export function createGround(shared: Record<"uEye" | "uSun" | "uAltitude" | "uDay" | "uEarth" | "uHasEarth", IUniform>, onChange: () => void) {
  const group = new Group();
  const tiles = new Map<string, Tile>();
  const heightTiles = new Map<string, { loaded: Promise<Heights>; usedAt: number }>();
  const stop = new AbortController();
  const nothing = new Texture();
  let loading = 0;
  let anisotropy = 1;
  let frame = 0;
  const shown = { value: 0 };
  let home: Home | null = null;
  /** The place whose surroundings are fetched before the camera gets there. */
  let early: { lat: number; lon: number; deepest: number } | null = null;

  function tileOf(id: TileId): Tile {
    const key = tileKey(id);
    let tile = tiles.get(key);
    if (!tile) {
      tile = { id, bounds: boundsOf(id), picture: null, mesh: null, state: "new", retryAt: Infinity, shownAt: 0, usedAt: 0 };
      tiles.set(key, tile);
    }
    return tile;
  }

  async function loadPicture(id: TileId): Promise<Texture> {
    const blob = await (await download(pictureUrl(id), stop.signal)).blob();
    const picture = new Texture(await createImageBitmap(blob));
    picture.flipY = false;
    picture.colorSpace = SRGBColorSpace;
    picture.minFilter = LinearMipmapLinearFilter;
    picture.wrapS = picture.wrapT = ClampToEdgeWrapping;
    picture.anisotropy = anisotropy;
    picture.needsUpdate = true;
    return picture;
  }

  async function readSlopes(id: TileId): Promise<Heights> {
    const metres = await readHeights(await (await download(heightUrl(id), stop.signal)).arrayBuffer());
    const { lat } = placeInTile(id, 0.5, 0.5);
    const pixel = (2 * Math.PI * Math.cos(MathUtils.degToRad(lat))) / METRE / 2 ** id.z / HEIGHT_SIZE;
    const slopes = new DataTexture(slopesOf(metres, pixel), HEIGHT_SIZE, HEIGHT_SIZE, RGFormat);
    slopes.magFilter = LinearFilter;
    slopes.minFilter = LinearMipmapLinearFilter;
    slopes.generateMipmaps = true;
    slopes.needsUpdate = true;
    return { metres, slopes };
  }

  /** The heights for a tile, or null for level ground. Neighbours share them. */
  function heightsFor(id: TileId): Promise<Heights> {
    if (id.z < HEIGHTS_FROM) return Promise.resolve(null);
    const { tile } = within(id, HEIGHTS_UP);
    const key = tileKey(tile);
    let entry = heightTiles.get(key);
    if (!entry) {
      entry = { loaded: readSlopes(tile), usedAt: frame };
      heightTiles.set(key, entry);
      entry.loaded.catch(() => heightTiles.delete(key));
    }
    entry.usedAt = frame;
    return entry.loaded;
  }

  function release(tile: Tile) {
    tile.picture?.dispose();
    tile.mesh?.geometry.dispose();
    tile.mesh?.material.dispose();
    if (tile.mesh) group.remove(tile.mesh);
    tile.picture = tile.mesh = null;
  }

  async function load(tile: Tile) {
    tile.state = "loading";
    loading++;
    const [picture, heights] = await Promise.allSettled([loadPicture(tile.id), heightsFor(tile.id)]);
    loading--;
    const found = picture.status === "fulfilled" ? picture.value : null;
    if (stop.signal.aborted) return found?.dispose();
    release(tile);
    tile.picture = found;
    const relief = heights.status === "fulfilled" ? heights.value : null;
    const part = within(tile.id, Math.min(HEIGHTS_UP, tile.id.z));
    const mesh = new Mesh(
      pieceOf(tile.id, tile.bounds.center, relief, home),
      new ShaderMaterial({
        vertexShader,
        fragmentShader,
        transparent: true,
        uniforms: {
          ...shared,
          uShown: shown,
          uPicture: { value: found ?? nothing },
          uHasPicture: { value: found ? 1 : 0 },
          uBefore: { value: nothing },
          uBeforePart: { value: new Vector4() },
          uHasBefore: { value: 0 },
          uSharp: { value: 1 },
          uSlopes: { value: relief?.slopes ?? nothing },
          uSlopesPart: { value: new Vector4(part.across, part.down, part.scale, 0) },
          uHasSlopes: { value: relief ? 1 : 0 },
        },
      }),
    );
    mesh.position.copy(tile.bounds.center);
    // Under everything else that can be seen through.
    mesh.renderOrder = -3;
    mesh.frustumCulled = false;
    mesh.visible = false;
    tile.mesh = mesh;
    tile.shownAt = 0;
    tile.retryAt = found && heights.status === "fulfilled" ? Infinity : performance.now() + PATIENCE;
    tile.state = "ready";
    group.add(mesh);
    onChange();
  }

  function fetchFirst(wanted: Tile[]) {
    const now = performance.now();
    const missing = wanted.filter((tile) => tile.state === "new" || (tile.state === "ready" && tile.retryAt < now));
    for (const tile of missing.slice(0, Math.max(0, AT_ONCE - loading))) void load(tile);
    return missing.length > 0;
  }

  /** While the ground is out of sight, the way down to the city gets ready. */
  function fetchEarly() {
    if (!early) return;
    const wanted: Tile[] = [];
    for (let z = ROOT_LEVEL; z <= early.deepest; z++) {
      const { x, y } = tileAt(early.lat, early.lon, z);
      const { across, down } = shareOf({ z, x, y }, early.lat, early.lon);
      // The four tiles whose corner is nearest.
      for (const dx of [0, across < 0.5 ? -1 : 1]) {
        for (const dy of [0, down < 0.5 ? -1 : 1]) {
          if (y + dy >= 0 && y + dy < 2 ** z) wanted.push(tileOf({ z, x: MathUtils.euclideanModulo(x + dx, 2 ** z), y: y + dy }));
        }
      }
    }
    for (const tile of wanted) tile.usedAt = frame;
    fetchFirst(wanted);
  }

  /** Forgets what was not in sight for the longest time. */
  function tidy() {
    if (tiles.size > KEPT) {
      const old = [...tiles].filter(([, tile]) => tile.usedAt < frame && tile.state !== "loading").sort(([, a], [, b]) => a.usedAt - b.usedAt);
      for (const [key, tile] of old.slice(0, tiles.size - KEPT)) {
        release(tile);
        tiles.delete(key);
      }
    }
    if (heightTiles.size <= KEPT / 4) return;
    // A tile that is drawn or loading still needs its heights.
    const needed = new Set([...tiles.values()].map(({ id }) => (id.z < HEIGHTS_FROM ? "" : tileKey(within(id, HEIGHTS_UP).tile))));
    for (const [key, { loaded }] of heightTiles) {
      if (needed.has(key)) continue;
      heightTiles.delete(key);
      void loaded.then((heights) => heights?.slopes.dispose(), () => {});
    }
  }

  function reshape() {
    for (const tile of tiles.values()) {
      if (!tile.mesh || tile.id.z < HEIGHTS_FROM) continue;
      const { mesh } = tile;
      void heightsFor(tile.id).catch(() => null).then((heights) => {
        if (tile.mesh !== mesh) return;
        mesh.geometry.dispose();
        mesh.geometry = pieceOf(tile.id, tile.bounds.center, heights, home);
        onChange();
      });
    }
  }

  const [toScreen, eye] = [new Matrix4(), new Vector3()];
  const frustum = new Frustum();

  return {
    group,

    setAnisotropy(most: number) {
      anisotropy = Math.min(8, most);
    },

    /** Fits the ground to the houses of a city, and fetches the pictures around it down to a level. */
    setHome(next: { lat: number; lon: number } | null, deepest: number) {
      if (next?.lat === early?.lat && next?.lon === early?.lon) return;
      early = next && { lat: next.lat, lon: next.lon, deepest };
      const wasLowered = home !== null;
      home = null;
      if (!early || !next) {
        if (wasLowered) reshape();
        return;
      }
      const id = tileAt(next.lat, next.lon, deepest);
      const chosen = early;
      const { scale, across, down } = within(id, HEIGHTS_UP);
      heightsFor(id).catch(() => null).then((heights) => {
        if (early !== chosen || stop.signal.aborted) return;
        const inside = shareOf(id, next.lat, next.lon);
        const height = heights ? heightAt(heights.metres, across + inside.across * scale, down + inside.down * scale) : 0;
        home = homeAt(next, height);
        reshape();
      });
      onChange();
    },

    /**
     * Chooses what to draw from here, and asks for what is missing. The camera has to be set up for the picture,
     * `pixels` high. `opacity` is how much of the ground is seen, and `deepest` the sharpest level that may be asked
     * for. Returns whether pictures of the ground are in sight.
     */
    update(camera: PerspectiveCamera, globe: Matrix4, pixels: number, opacity: number, deepest: number): boolean {
      for (const mesh of group.children) mesh.visible = false;
      group.visible = opacity > 0;
      shown.value = opacity;
      if (!group.visible) {
        fetchEarly();
        return false;
      }
      frame++;
      const now = performance.now();
      toScreen.multiplyMatrices(camera.projectionMatrix, camera.matrixWorld.clone().invert()).multiply(globe);
      frustum.setFromProjectionMatrix(toScreen);
      eye.setFromMatrixPosition(camera.matrixWorld).applyMatrix4(globe.clone().invert());
      const altitude = Math.max(1e-4, eye.length() - 1);
      /** How far from the camera the ground goes below the horizon, with a little for mountains behind it. */
      const horizon = Math.sqrt(altitude * (2 + altitude)) + 0.05;
      const perRadius = pixels / (2 * Math.tan(MathUtils.degToRad(camera.fov) / 2));
      const wide = new Sphere();

      const awayFrom = (tile: Tile) => Math.max(altitude * 0.8, tile.bounds.center.distanceTo(eye) - tile.bounds.radius + PEAK);
      const sightOf = (id: TileId) => {
        const { bounds } = tileOf(id);
        const away = bounds.center.distanceTo(eye) - bounds.radius;
        // What is just outside the picture is ready when the camera gets there.
        wide.set(bounds.center, bounds.radius * 1.4);
        if (away > horizon || !frustum.intersectsSphere(wide)) return { isSeen: false, isCoarse: false };
        const { lat } = placeInTile(id, 0.5, 0.5);
        const pixel = (2 * Math.PI * Math.cos(MathUtils.degToRad(lat))) / 2 ** id.z / PICTURE_SIZE;
        return { isSeen: true, isCoarse: (pixel * perRadius) / awayFrom(tiles.get(tileKey(id))!) > COARSE };
      };

      // Nothing in the picture has to wait for what is outside it.
      const isReady = (id: TileId) => {
        const tile = tileOf(id);
        return tile.mesh !== null || !frustum.intersectsSphere(tile.bounds);
      };

      const wanted: Tile[] = [];
      let hasPictures = false;
      for (let i = 0; i < 4 ** ROOT_LEVEL; i++) {
        const root = { z: ROOT_LEVEL, x: i % 2 ** ROOT_LEVEL, y: i >> ROOT_LEVEL };
        const chosen = chooseTiles(root, deepest, sightOf, isReady);
        wanted.push(...chosen.wanted.map(tileOf));
        for (const id of chosen.drawn) {
          const tile = tileOf(id);
          if (!tile.mesh) continue;
          const { uniforms } = tile.mesh.material;
          if (tile.shownAt === 0) {
            tile.shownAt = now;
            const before = id.z > ROOT_LEVEL ? within(id, 1) : null;
            const picture = before && tiles.get(tileKey(before.tile))?.picture;
            uniforms.uBefore!.value = picture ?? nothing;
            uniforms.uHasBefore!.value = picture ? 1 : 0;
            if (before) uniforms.uBeforePart!.value.set(before.across, before.down, before.scale, 0);
          }
          uniforms.uSharp!.value = Math.min(1, (now - tile.shownAt) / SHARPENING);
          if (uniforms.uSharp!.value < 1) onChange();
          tile.mesh.visible = true;
          hasPictures ||= tile.picture !== null;
        }
      }
      for (const tile of wanted) tile.usedAt = frame;
      wanted.sort((a, b) => a.id.z - b.id.z || awayFrom(a) - awayFrom(b));
      fetchFirst(wanted);
      tidy();
      return hasPictures;
    },

    dispose() {
      stop.abort();
      for (const tile of tiles.values()) release(tile);
      for (const { loaded } of heightTiles.values()) void loaded.then((heights) => heights?.slopes.dispose(), () => {});
      nothing.dispose();
    },
  };
}
