import {
  Box3,
  Group,
  LinearMipmapLinearFilter,
  MathUtils,
  PerspectiveCamera,
  Quaternion,
  Raycaster,
  Scene,
  Sphere,
  SRGBColorSpace,
  Texture,
  TextureLoader,
  Vector2,
  Vector3,
  type Mesh,
  type Object3D,
  type WebGLRenderer,
} from "three";
import type { ModelId } from "@/models/catalog";
import { loadLandmark, loadModel } from "@/models/load";
import { ORBIT_RADIUS } from "@/lib/look";
import { inOrbit, isBehindEarth } from "../globe/geometry";
import { createGround } from "./ground";
import { createClouds } from "./clouds";
import { createCities, createStars, createTown } from "./lights";
import { createNeighbourhood, landmarkFromRoof } from "./neighbourhood";
import { onRing, reachOf, type Ring, type RingLayer } from "./rings";
import { altitudeKm, METRE, placeLandmark, type Spot, type Stage, type View } from "./shots";
import { createSky } from "./sky";
import type { Line } from "./layers";
import { createSpace, SWING, type Berth, type Show } from "./space";

const between = (value: number, low: number, high: number) => MathUtils.smoothstep(value, low, high);
const SPACE_KM = 150;
/** Lower than this there is only the city. */
const GROUND_KM = 1;
/** Levels of the pictures of the ground: as sharp as they come, and so coarse that they do not tell a city. */
const [SHARPEST, REGION] = [14, 7];
const CENTRE = new Vector3(0, 1, 0);

/** Pieces of an orbit that a tap is compared with. */
const PICKED_STEPS = 72;

/** Where around the Earth the name of a layer can stand, in degrees from the right of the picture, the best place first. */
const NAMES_AT: Record<RingLayer, readonly number[]> = {
  lowest: [270],
  low: [90],
  medium: [35, 145, 60, 120, 325, 215],
  high: [110, 70, 150, 30, 250, 290],
};

/** Everything that decides one picture. */
export type Frame = {
  view: View;
  show: Show;
  /** Where the middle of the view goes on the screen, from -1 to 1, to leave room for text. */
  offset: { x: number; y: number };
};

/** Points on the screen in pixels, for text on the page; null when they cannot be seen. */
export type Labels = {
  /** Whether pictures from another server are in sight, whose makers have to be named. */
  hasPictures: boolean;
  altitudeKm: number;
  /** At the edge of the orbits of each layer. */
  layers: Record<RingLayer | "geostationary", Vector2 | null>;
  vertical: Vector2 | null;
  horizontal: Vector2 | null;
  home: Vector2 | null;
  /** Over the top of the building of the city. */
  landmark: Vector2 | null;
  /** Over the top of the large satellite. */
  satellite: Vector2 | null;
  /** At what `mark` named. */
  marked: Vector2 | null;
};

/** `at` is a point on the axes of the globe, and `dot` the number of a satellite among those with a real place. */
export type Picked = { position: number; at: Vector3 } | { ring: Ring; at: Vector3 } | { dot: number; at: Vector3 } | { lat: number; lon: number } | null;

/** Frees what the graphics card holds for a part of the scene. */
function release(root: Object3D) {
  root.traverse((object) => {
    const { geometry, material } = object as Partial<Mesh>;
    geometry?.dispose();
    for (const one of [material ?? []].flat()) {
      for (const value of Object.values(one)) if (value instanceof Texture) value.dispose();
      one.dispose();
    }
  });
}

/**
 * The world of the home page: a quarter of a town, the Earth with its air, and the satellites. `onChange` is
 * called when something that was downloaded later has joined the picture.
 */
export function createFilm(onChange: () => void = () => {}) {
  const camera = new PerspectiveCamera();
  const sky = createSky();
  const town = createTown(5200);
  const stars = createStars(700);
  const quarter = createNeighbourhood();
  quarter.group.scale.setScalar(METRE);
  const space = createSpace();
  const clouds = createClouds();
  let stage: Stage | null = null;
  let renderer: WebGLRenderer | null = null;
  const landmark = new Group();
  /** The building in it, by its name, and its size in metres. */
  let building: { id: string | null; height: number; width: number } = { id: null, height: 0, width: 0 };
  /** What the large satellite looks like as long as there is no model of its own. */
  const generalCraft = [...space.hero.children];
  /** The direction for which the building stands behind the roofs, when it is not that of the film. */
  let facing: number | null = null;
  /** Where the Sun of the city is now, on the way onto the roof. The film has a dusk of its own. */
  let realSun: Vector3 | null = null;
  let lastSun: Vector3 | null = null;
  /** How far the light is that of the real Sun. */
  let real = 0;
  const sun = new Vector3();
  let craft: ModelId | null = null;
  let heroAt: number | null = null;
  let heroSize = 1;
  let rings: readonly Ring[] = [];
  /** The point that the short information about a satellite stands beside. */
  let marked: { at: Vector3; dot: number | null } | null = null;
  let berths: readonly Berth[] = [];
  let reach: Partial<Record<RingLayer, number>> = {};
  let cities: ReturnType<typeof createCities> | null = null;
  let earth: Texture | null = null;
  let isDisposed = false;
  const ground = createGround(sky.uniforms, onChange);
  space.globe.add(ground.group);
  let isMap = false;

  // Each depth of the picture is a scene of its own, from the sky to what stands nearest.
  const [backdrop, lights, near, far, air] = [new Scene(), new Scene(), new Scene(), new Scene(), new Scene()];
  backdrop.add(sky.mesh, stars.points);
  sky.mesh.renderOrder = -1;
  lights.add(town.points);
  near.add(quarter.group, landmark);
  far.add(space.group);
  air.add(clouds.group);

  const drawing = new Vector2();
  const screen = new Vector2();
  const eyeOnGlobe = new Vector3();

  const place = (point: Vector3) => {
    const { x, y, z } = point.project(camera);
    return z < 1 && Math.abs(x) < 0.97 && Math.abs(y) < 0.97
      ? new Vector2(((x + 1) / 2) * screen.x, ((1 - y) / 2) * screen.y)
      : null;
  };

  /** Readies a part that was downloaded later, so that the picture does not stop when it joins. */
  const prepare = (part: Object3D, scene: Scene) => renderer?.compileAsync(part, camera, scene);

  function placeBuilding() {
    if (landmark.children.length === 0) return;
    const { at, scale } = facing === null ? placeLandmark(stage!, building) : landmarkFromRoof(stage!, building, facing);
    landmark.position.copy(at).multiplyScalar(METRE);
    landmark.scale.setScalar(scale * METRE);
    // Its front looks a little past the camera, so that it shows a side too.
    landmark.rotation.y = Math.atan2(-at.x, -at.z) + 0.35;
  }

  /** Lights the picture from this height in kilometres, and returns how high the Sun stands over the city in degrees. */
  function lightUp(height: number): number {
    // The hour of the city takes over while the ground is still far away, bit by bit wherever the camera starts.
    const wanted = realSun ? 1 - between(Math.log10(Math.max(height, 0.001)), 1.8, 3.4) : 0;
    const before = real;
    real += MathUtils.clamp(wanted - real, -0.03, 0.03);
    sun.copy(stage!.sun);
    if (real > 0 && lastSun) sun.applyQuaternion(new Quaternion().slerp(new Quaternion().setFromUnitVectors(stage!.sun, lastSun), real));
    sky.uniforms.uSun.value.copy(sun);
    cities?.uniforms.uSun.value.copy(sun).applyMatrix4(stage!.back);
    const sunHeight = Math.asin(MathUtils.clamp(sun.y, -1, 1)) * MathUtils.RAD2DEG;
    if (real > 0) quarter.light(sun, sunHeight);
    else if (before > 0) quarter.toDusk();
    return sunHeight;
  }

  /** Puts the building of the city behind its roofs. */
  async function build() {
    const id = stage!.landmark?.id ?? null;
    if (id === building.id) return placeBuilding();
    building = { id, height: 0, width: 0 };
    landmark.children.forEach(release);
    landmark.clear();
    if (id === null) return;
    // Without it the city has only its roofs.
    const made = await loadLandmark(id).catch(() => null);
    if (!made) return;
    if (!isDisposed && building.id === id) await prepare(made, near);
    if (isDisposed || building.id !== id) return release(made);
    const size = new Box3().setFromObject(made).getSize(new Vector3());
    building = { id, height: size.y, width: Math.max(size.x, size.z) };
    landmark.add(made);
    placeBuilding();
    onChange();
  }

  /**
   * `motion` is the time in seconds for what moves by itself: cars, clouds and the wave. `moment` is when the
   * satellites are where they are shown.
   */
  function draw(renderer: WebGLRenderer, { view, show, offset }: Frame, motion: number, moment: number): Labels {
    renderer.getSize(screen);
    renderer.getDrawingBufferSize(drawing);
    const pixel = drawing.y / screen.y;
    const distance = view.eye.distanceTo(view.focus);
    const height = altitudeKm(view.eye);
    const altitude = height / 6378.137;
    isMap = show.ground === 1 && show.dusk === 0;
    // The picture of the whole Earth stays as it is. Closer than this it would be a blur.
    const isClose = show.ground * (1 - between(Math.log(altitude), Math.log(0.9), Math.log(2.2)));
    const day = isClose * MathUtils.lerp(1, between(Math.log10(height), 0.7, 2.4), show.dusk);

    camera.fov = view.fov;
    camera.aspect = screen.x / screen.y;
    camera.up.copy(view.up);
    camera.position.copy(view.eye);
    camera.lookAt(view.focus);
    camera.updateMatrixWorld();
    const lens = (closest: number, farthest: number) => {
      camera.near = closest;
      camera.far = farthest;
      camera.updateProjectionMatrix();
      camera.projectionMatrix.elements[8] = -offset.x;
      camera.projectionMatrix.elements[9] = -offset.y;
      camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert();
    };

    renderer.autoClear = false;
    renderer.clear();

    lens(0.1, 10);
    sky.uniforms.uUnproject.value.copy(camera.projectionMatrixInverse);
    sky.uniforms.uTurnCamera.value.setFromMatrix4(camera.matrixWorld);
    sky.uniforms.uEye.value.copy(view.eye);
    sky.uniforms.uAbove.value = view.eye.lengthSq() + 2 * view.eye.y;
    sky.uniforms.uAltitude.value = altitude;
    sky.uniforms.uDay.value = day;
    const sunHeight = lightUp(height);
    // The clouds belong to the city, and would hide the ground.
    sky.uniforms.uClouds.value = 1 - show.ground * (1 - show.dusk);
    sky.uniforms.uDrift.value = motion * 0.0012;
    if (earth) sky.uniforms.uHasEarth.value = Math.min(1, sky.uniforms.uHasEarth.value + 0.04);
    stars.uniforms.uScale.value = pixel;
    stars.uniforms.uEye.value.copy(view.eye);
    stars.uniforms.uAbove.value = sky.uniforms.uAbove.value;
    renderer.render(backdrop, camera);

    const drawTown = () => {
      const fade = (1 - between(Math.log10(height), 2.3, 3.1)) * (1 - day) * (1 - between(sunHeight, -4, 6));
      if (fade === 0) return;
      lens(distance * 0.02, distance * 60);
      town.uniforms.uScale.value = pixel;
      town.uniforms.uFade.value = fade;
      renderer.render(lights, camera);
    };
    const isFar = height > (show.ground > 0 ? GROUND_KM : SPACE_KM);
    let hasPictures = false;
    if (isFar) drawSpace();
    // From high up the street lights outshine the roofs; near the ground the roofs stand in front of them.
    if (height < 0.7) drawTown();
    if (height < 6) {
      lens(1.5 * METRE, 12000 * METRE);
      quarter.move(motion);
      renderer.clearDepth();
      renderer.render(near, camera);
    }
    if (height >= 0.7) drawTown();
    clouds.show(view.eye, height, show.dusk, sunHeight);
    if (clouds.group.visible) {
      lens(20 * METRE, 150_000 * METRE);
      renderer.render(air, camera);
    }

    function drawSpace() {
      const shown = between(Math.log10(height), 2.2, 3.5);
      // Closer than the ground below, or the Earth would not hide the satellites behind it.
      lens(Math.min(0.05, altitude * 0.3, distance * 0.3), 120);
      eyeOnGlobe.copy(stage!.toGlobe(view.eye));
      if (cities) {
        cities.uniforms.uScale.value = pixel;
        cities.uniforms.uFade.value = shown * (1 - day);
        cities.uniforms.uEye.value.copy(eyeOnGlobe);
        cities.points.visible = shown > 0;
      }
      space.soft.position.copy(view.eye).sub(view.focus);
      // From close by, the mark on the home would cover the city.
      space.home.scale.setScalar(Math.min(1, view.eye.length() / 4));
      space.home.position.setLength(1 + Math.min(0.002, altitude * 0.02));
      const groundShown = isClose * between(height, GROUND_KM, 3);
      hasPictures = ground.update(camera, space.globe.matrixWorld, drawing.y, groundShown, isMap ? SHARPEST : REGION);
      space.show(show, heroAt, motion, moment, pixel, drawing);
      // The words beside a satellite go with it.
      if (marked && marked.dot !== null) space.dots.each((index, at) => index === marked!.dot && marked!.at.copy(at));
      renderer.clearDepth();
      renderer.render(far, camera);
    }

    // The middle of what no panel covers, and how far from it a name is still easy to read.
    const middle = new Vector2(((1 + offset.x) / 2) * screen.x, ((1 - offset.y) / 2) * screen.y);
    const roomy = (at: Vector2 | null) =>
      at && Math.abs(at.x - middle.x) < (screen.x / 2) * (1 - Math.abs(offset.x)) - 64 && at.y > 130 && at.y < screen.y * (1 - offset.y) - 100 ? at : null;
    const [right, above] = [new Vector3(), new Vector3()];
    camera.matrixWorld.extractBasis(right, above, new Vector3());
    const nameAt = (layer: RingLayer) => {
      const radius = reach[layer];
      if (!isFar || altitude < 0.6 || show.layers < 0.5 || radius === undefined) return null;
      for (const degrees of NAMES_AT[layer]) {
        const angle = MathUtils.degToRad(degrees);
        const out = right.clone().multiplyScalar(Math.cos(angle)).addScaledVector(above, Math.sin(angle));
        const at = roomy(place(out.multiplyScalar(radius).sub(CENTRE)));
        if (at) return at;
      }
      return null;
    };
    // The belt is a flat ring, so its name goes where it reaches farthest to the side.
    const aside = right.clone().addScaledVector(stage!.north, -right.dot(stage!.north)).setLength(ORBIT_RADIUS);
    const nearest = right.clone().cross(stage!.north).negate().setLength(ORBIT_RADIUS);
    const isHomeHidden = isBehindEarth(eyeOnGlobe, CENTRE.clone().applyMatrix4(stage!.back).multiplyScalar(1.01));
    return {
      hasPictures,
      altitudeKm: height,
      layers: {
        lowest: nameAt("lowest"),
        low: nameAt("low"),
        medium: nameAt("medium"),
        high: nameAt("high"),
        geostationary: isFar && altitude > 0.6 && show.layers > 0.5 && show.belt > 0.5
            ? (roomy(place(aside.clone().sub(CENTRE))) ?? roomy(place(aside.clone().negate().sub(CENTRE))) ?? roomy(place(nearest.sub(CENTRE))))
            : null,
      },
      vertical: isFar && show.swing > SWING * 0.8 ? place(space.crest("vertical", 1.75, SWING * 1.12)) : null,
      horizontal: isFar && show.horizontal > 3 ? place(space.crest("horizontal", 1.2, SWING * 1.05)) : null,
      landmark:
        height < 3 && landmark.children.length > 0
          ? place(landmark.position.clone().add(new Vector3(0, building.height * landmark.scale.y, 0)))
          : null,
      marked: isFar && marked && !isBehindEarth(eyeOnGlobe, marked.at) ? place(stage!.fromGlobe(marked.at)) : null,
      home: isFar && !isHomeHidden ? place(new Vector3()) : null,
      satellite: isFar && show.hero > 0.5 ? place(space.target.clone().addScaledVector(stage!.north, 0.66 * heroSize * show.hero)) : null,
    };
  }

  /** Shows the large satellite as this model, or as a general one. */
  async function setCraft(id: ModelId | null) {
    if (id === craft) return;
    craft = id;
    const made = id && (await loadModel(id).catch(() => null));
    if (made && !isDisposed && craft === id) await prepare(made, far);
    if (isDisposed || craft !== id) return made ? release(made) : undefined;
    const before = [...space.hero.children];
    space.hero.clear();
    space.hero.add(...(made ? [made] : generalCraft));
    if (before[0] !== generalCraft[0]) before.forEach(release);
    onChange();
  }

  /** Whether the last picture was taken from far enough to turn the globe and to pick from it. */
  const isInSpace = () => isMap || altitudeKm(camera.position) > SPACE_KM;

  /** The place on the ground at a point of the screen. */
  function groundAt(x: number, y: number): { lat: number; lon: number } | null {
    if (!stage) return null;
    const ray = new Raycaster();
    ray.setFromCamera(new Vector2((x / screen.x) * 2 - 1, 1 - (y / screen.y) * 2), camera);
    const hit = ray.ray.intersectSphere(new Sphere(CENTRE.clone().negate(), 1), new Vector3());
    if (!hit) return null;
    const on = stage.toGlobe(hit);
    return { lat: MathUtils.radToDeg(Math.asin(on.y)), lon: MathUtils.radToDeg(Math.atan2(-on.z, on.x)) };
  }

  /** What a visitor means who taps the picture. Satellites are small, so the nearest one counts. */
  function pick(x: number, y: number): Picked {
    if (!isInSpace()) return null;
    let closest: { dot: number; at: Vector3 } | null = null;
    let least = 14;
    space.dots.each((dot, there) => {
      const at = isBehindEarth(eyeOnGlobe, there) ? null : place(stage!.fromGlobe(there));
      const away = at ? Math.hypot(at.x - x, at.y - y) : Infinity;
      if (away < least) [closest, least] = [{ dot, at: there.clone() }, away];
    });
    if (closest) return closest;
    let nearest: { position: number; away: number } | null = null;
    for (const { position } of berths) {
      const point = inOrbit(position);
      if (isBehindEarth(eyeOnGlobe, point)) continue;
      const at = place(stage!.fromGlobe(point));
      const away = at ? Math.hypot(at.x - x, at.y - y) : Infinity;
      if (away < (nearest?.away ?? 28)) nearest = { position, away };
    }
    if (nearest) return { position: nearest.position, at: inOrbit(nearest.position) };
    let line: { ring: Ring; at: Vector3; away: number } | null = null;
    for (const ring of rings) {
      if (ring.isFaint) continue;
      let before: { at: Vector3; on: Vector2 } | null = null;
      for (let step = 0; step <= PICKED_STEPS; step++) {
        const at = new Vector3(...onRing(ring, step / PICKED_STEPS));
        const on = isBehindEarth(eyeOnGlobe, at) ? null : place(stage!.fromGlobe(at));
        if (on && before) {
          // The nearest point of this short piece, which is almost straight.
          const piece = on.clone().sub(before.on);
          const along = MathUtils.clamp(new Vector2(x, y).sub(before.on).dot(piece) / (piece.lengthSq() || 1), 0, 1);
          const away = before.on.clone().addScaledVector(piece, along).distanceTo(new Vector2(x, y));
          if (away < (line?.away ?? 9)) line = { ring, at: before.at.clone().lerp(at, along), away };
        }
        before = on && { at, on };
      }
    }
    if (line) return { ring: line.ring, at: line.at };
    return groundAt(x, y);
  }

  return {
    draw,
    pick,
    groundAt,
    isInSpace,

    setFleet(next: readonly Berth[]) {
      berths = next;
      space.setFleet(next);
    },

    setRings(next: readonly Ring[]) {
      rings = next;
      reach = reachOf(next.filter((ring) => !ring.isFaint));
      space.setRings(next);
    },

    dots: space.dots,
    setOrbits: (lines: readonly Line[], at: number) => space.setOrbits(lines, at),
    setGround: (line: Line | null) => space.setGround(line),
    /** Moves the large satellite on. */
    follow: (spot: Spot) => space.follow(stage!, spot),

    /** Follows a point, or a satellite that moves. */
    mark(at: Vector3 | null, dot: number | null = null) {
      marked = at && { at: at.clone(), dot };
    },

    /**
     * Sets everything up for a home. The line and the large satellite go to `spot`, or to the
     * satellite of the film.
     */
    aim(next: Stage, spot: Spot | null, isHomeShown: boolean) {
      stage = next;
      heroAt = spot ? spot.position : next.satellite;
      heroSize = spot?.size ?? 1;
      sky.uniforms.uToGlobe.value.setFromMatrix4(next.back);
      quarter.aim(next);
      town.points.rotation.y = quarter.group.rotation.y;
      space.aim(next, spot, isHomeShown);
      ground.setHome(isHomeShown ? next.place : null, REGION);
      void build();
    },

    setCraft,

    /** Puts the building of the city into the picture of someone on the roof, in this direction, or back into that of the film. */
    face(azimuth: number | null) {
      facing = azimuth;
      if (stage) placeBuilding();
    },

    /** Lights the city as it is lit now, by the Sun in this direction, or again as in the film. */
    setSun(direction: Vector3 | null) {
      realSun = direction;
      lastSun = direction ?? lastSun;
    },

    /** Prepares every part before it is first shown, so that nothing stutters then. */
    warmUp(on: WebGLRenderer) {
      renderer = on;
      return Promise.all([backdrop, lights, near, far, air].map((scene) => on.compileAsync(scene, camera)));
    },

    /** Downloads the picture of the Earth and the city lights. The film can start without them. */
    async load(isLarge: boolean, anisotropy: number) {
      const [picture, data] = await Promise.all([
        new TextureLoader().loadAsync(isLarge ? "/earth/earth-4096.webp" : "/earth/earth-2048.webp"),
        fetch("/earth/lights.bin").then((response) => (response.ok ? response.arrayBuffer() : new ArrayBuffer(0))),
      ]);
      if (isDisposed) return picture.dispose();
      picture.colorSpace = SRGBColorSpace;
      picture.minFilter = LinearMipmapLinearFilter;
      picture.anisotropy = Math.min(4, anisotropy);
      ground.setAnisotropy(anisotropy);
      earth = picture;
      sky.uniforms.uEarth.value = picture;
      cities = createCities(new Int16Array(data));
      cities.points.visible = false;
      cities.points.renderOrder = -2;
      space.globe.add(cities.points);
    },

    dispose() {
      isDisposed = true;
      earth?.dispose();
      ground.dispose();
      generalCraft.forEach(release);
      for (const scene of [backdrop, lights, near, far, air]) release(scene);
      sky.uniforms.uNoise.value.dispose();
    },
  };
}

export type Film = ReturnType<typeof createFilm>;
