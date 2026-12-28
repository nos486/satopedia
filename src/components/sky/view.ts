import {
  BoxGeometry,
  Color,
  DirectionalLight,
  Group,
  HemisphereLight,
  MathUtils,
  Matrix4,
  Mesh,
  MeshBasicMaterial,
  MeshLambertMaterial,
  PerspectiveCamera,
  Quaternion,
  Scene,
  Vector2,
  Vector3,
  type Material,
  type Texture,
  type WebGLRenderer,
} from "three";
import { look } from "@/lib/look";
import { angleBetween, azimuthOf, elevationOf, toward, unit, type Vec } from "@/lib/sky/directions";
import { frameAt, heavensAt, starVector, turnToSky, type Frame, type Heavens, type Planet, type Point } from "@/lib/sky/heavens";
import { famousName, NAMED_FIGURES, NAMED_STARS, type FigureName, type StarName } from "@/lib/sky/names";
import { pictureFov, type Hold } from "@/lib/sky/phone";
import { sight, visibilityOf, type Sighting, type Track } from "@/lib/sky/passers";
import { satelliteGeometry } from "../globe/geometry";

import { createDome } from "./dome";
import { createLabels, createPointer, type Label } from "./labels";
import { createFigures, createGlints, createMoon, createRibbon, createStars, MOON_ENLARGED, SKY } from "./lights";
import { createTown, EYE, landmarkAzimuth } from "./town";
import { createWorld } from "./worlds";

export type Target =
  | { kind: "belt"; position: number }
  | { kind: "passer"; id: number }
  | { kind: "world"; name: Planet | "moon" };
export const sameTarget = (a: Target | null, b: Target | null) => JSON.stringify(a) === JSON.stringify(b);

/** Where a camera looks, in degrees: from true north, above the horizon, and from the top of the picture to its foot. */
export type Look = { azimuth: number; elevation: number; fov: number };

export type Layer = "belt" | "passers" | "stars" | "names";

export type Settings = {
  place: Point;
  positions: readonly { position: number; count: number }[];
  tracks: readonly Track[];
  /** False shows only what the eye can see. */
  drawn: boolean;
  layers: Record<Layer, boolean>;
  target: Target | null;
  /** Every known geostationary position, by which the camera from space turns the town. */
  allPositions: readonly number[];
  /** Draws what a receiver hears from the satellites in `tracks`: all of them, or only the chosen one brightly. */
  hasSignals: boolean;
  /** The size of the camera picture that is behind the sky, which then has no town and no sky of its own. */
  picture: { width: number; height: number } | null;
  /** No movement that the visitor did not ask for. */
  still: boolean;
  /** Where the details card is, so that the model stands beside it. */
  card: "top" | "bottom";
  /** Where the part of the picture that no panel covers has its middle, from -1 on the left to 1. */
  middle: number;
  loadModel: (target: Target) => Promise<Group> | null;
  text: {
    wind: (azimuth: number) => string;
    sun: string;
    star: (name: StarName) => string;
    figure: (name: FigureName) => string;
    world: (name: Planet | "moon") => string;
    passer: (track: Track) => string;
    position: (position: number) => string;
  };
};

type Moving = { track: Track; from: number; to: number; a: Vec | null; b: Vec | null; now: Vec | null; sight: Sighting | null; trail: Vec[]; trailAt: number };

const WINDS = [0, 45, 90, 135, 180, 225, 270, 315];
const TINTS = {
  sun: new Color("#ffe27a"),
  moon: new Color("#eef2ff"),
  belt: new Color("#f0b23e"),
  lit: new Color("#e2f3ff"),
  shade: new Color("#5b8296"),
  station: new Color("#ffe9b8"),
  chosen: new Color("#ffcf6e"),
};
const PLANET_TINTS: Record<Planet, Color> = {
  mercury: new Color("#cfc6bb"),
  venus: new Color("#fff3d2"),
  mars: new Color("#ff9a66"),
  jupiter: new Color("#ffe6c4"),
  saturn: new Color("#f5dca0"),
};
const TRAILS = 14;
/** How fast the picture follows the phone, and how much closer than its camera it can go. */
const HELD_PACE = 14;
const CLOSEST = 5;
const UP = new Vector3(0, 1, 0);
const SIGNALS = 48;
const SIGNAL_POINTS = 24;
const TRAIL_STEP = 15_000;
const MINUTE = 60_000;

const closer = (delta: number, pace: number) => 1 - Math.exp(-delta * pace);
/** The shorter way around between two azimuths. */
const turnBetween = (from: number, to: number) => MathUtils.euclideanModulo(to - from + 180, 360) - 180;

/** A phone that lies in the hand, 15 cm long, with a map on its screen. */
function createPhone(): Group {
  const phone = new Group();
  const part = (size: [number, number, number], at: [number, number, number], color: string) => {
    const mesh = new Mesh(new BoxGeometry(...size), new MeshBasicMaterial({ color }));
    mesh.position.set(...at);
    phone.add(mesh);
  };
  part([0.078, 0.158, 0.008], [0, 0, 0], "#1d262b");
  part([0.071, 0.15, 0.001], [0, 0, 0.0045], "#bcd3c6");
  part([0.071, 0.008, 0.001], [0, 0, 0.0052], "#f3ead2");
  part([0.009, 0.15, 0.001], [0, 0, 0.0052], "#f3ead2");
  part([0.026, 0.03, 0.001], [0.018, -0.03, 0.0052], "#8fb99a");
  part([0.011, 0.011, 0.002], [0, 0, 0.0058], "#2f7fd6");
  return phone;
}

export function createSkyView(holder: HTMLElement, first: Settings) {
  let settings = first;
  const camera = new PerspectiveCamera(60, 1, 0.1, 400);
  camera.rotation.order = "YXZ";
  const dome = createDome();
  const moon = createMoon();
  const glints = createGlints(3000);
  const belt = createRibbon(200, "#f0b23e", "belt");
  const horizon = createRibbon(121, "#bfe6ff", "horizon");
  horizon.set(Array.from({ length: 121 }, (_, i) => toward(i * 3, 0)));
  const path = createRibbon(260, "#ffe3a3", "path");
  const trails = Array.from({ length: TRAILS }, () => createRibbon(16, "#bfe6ff", "trail"));
  // The phone in the visitor's hand, and what it hears. In front of the roofs, since it is nearer.
  const signals = Array.from({ length: SIGNALS }, () => createRibbon(SIGNAL_POINTS, "#8fe3c8", "signal"));
  const hand = new Scene();
  hand.add(...signals.map((signal) => signal.mesh));
  const phone = createPhone();
  const nearby = new Scene();
  nearby.add(phone);
  const heavenly = new Group(); // turns with the stars
  heavenly.matrixAutoUpdate = false;
  const backdrop = new Scene();
  backdrop.add(dome.mesh, heavenly, horizon.mesh, belt.mesh, path.mesh, ...trails.map((trail) => trail.mesh), moon.mesh, glints.points);
  moon.mesh.renderOrder = 2;
  glints.points.renderOrder = 3;
  const city = createTown();
  const labels = createLabels(holder);
  const pointer = createPointer(holder);

  let stars: ReturnType<typeof createStars> | null = null;
  let figures: ReturnType<typeof createFigures> | null = null;

  // The chosen satellite or planet close up, in front of everything else.
  const close = new Scene();
  const key = new DirectionalLight("#fff4e2", 3);
  const rim = new DirectionalLight("#7fc3dd", 1.1);
  rim.position.set(-2, 1.5, -3);
  const soft = new HemisphereLight("#9dbfd0", "#3a2c20", 0.75);
  close.add(key, rim, soft);
  const lens = new PerspectiveCamera(30, 1, 0.1, 20);
  lens.position.z = 4;
  const sunInView = new Vector3(0, 0, 1);
  let model: { holder: Group; size: number; isWorld: boolean } | null = null;
  let loading = 0;
  let growth = 0;

  const eye = { yaw: 180, pitch: 3, fov: 60, shiftX: 0, shiftY: 0 };
  const aim = { yaw: 180, pitch: 22, fov: 60 };
  /** How the phone is held, while the view follows it, and how far the visitor turned the view to correct the compass. */
  let held: Quaternion | null = null;
  let corrected = 0;
  const heldNow = new Quaternion();
  /** How much closer than the camera's own picture. */
  let closeness = 1;
  let isFollowing = false;
  let hasTurned = false;
  /** Seconds since the first picture. The look from the roofs up to the sky takes its time. */
  let age = 0;
  let drawnShare = settings.drawn ? 1 : 0;

  let moving: Moving[] = [];
  let beltLine: Vec[] = [];
  let beltPoints: { position: number; count: number; direction: Vec }[] = [];
  let heavens: Heavens | null = null;
  let heavensAtTime = NaN;
  /** Where the Sun, Moon and planets stand among the stars, so that they turn smoothly with the sky. */
  let among: { sun: Vec; moon: Vec; planets: Vec[] } | null = null;
  let pathFor = "";
  let pathUntil = 0;
  let clickable: { target: Target; direction: Vec; reach: number }[] = [];
  const screen = new Vector2(1, 1);
  const drawing = new Vector2(1, 1);
  const point = new Vector3();
  const spin = new Quaternion();
  const sun = new Vector3(0, -1, 0);

  /** Straight above the middle of the belt, which is south in the northern half of the world. */
  function middleOfBelt(place: Point): Vec {
    const best = look(place.lat, place.lon, place.lon);
    return best.elevation > 0 ? toward(best.azimuth, best.elevation) : toward(place.lat > 0 ? 180 : 0, 5);
  }

  const isTall = () => screen.x < screen.y;
  const wideView = () => (isTall() ? 84 : 76);
  /** The height to look at so that the roofs fill the foot of the picture. */
  const restingPitch = () =>
    Math.atan((isTall() ? 0.68 : 0.62) * Math.tan((wideView() / 2) * MathUtils.DEG2RAD)) * MathUtils.RAD2DEG;

  function setPlace(place: Point) {
    city.aim(place, settings.allPositions);
    beltLine = [];
    for (let away = -82; away <= 82; away += 1) {
      const { azimuth, elevation } = look(place.lat, place.lon, place.lon + away);
      if (elevation > -1) beltLine.push(toward(azimuth, elevation));
    }
    belt.set(beltLine);
    moving = [];
    setTracks();
    pathFor = "";
    heavensAtTime = NaN;
  }

  /** Satellites that were there before keep what is known of them. */
  function setTracks() {
    const before = new Map(moving.map((one) => [one.track, one]));
    moving = settings.tracks.map((track) => before.get(track) ?? ({ track, from: NaN, to: NaN, a: null, b: null, now: null, sight: null, trail: [], trailAt: NaN }));
  }

  function setPositions() {
    const { place, positions } = settings;
    beltPoints = positions.flatMap(({ position, count }) => {
      const { azimuth, elevation } = look(place.lat, place.lon, position);
      return elevation > 0 ? [{ position, count, direction: toward(azimuth, elevation) }] : [];
    });
  }

  function dropModel() {
    if (!model) return;
    model.holder.removeFromParent();
    disposeOf(model.holder);
    model = null;
  }

  function setTarget(target: Target | null) {
    const ticket = ++loading;
    dropModel();
    growth = 0;
    isFollowing = target !== null;
    pathFor = "";
    closeness = settings.picture ? closeness : 1;
    if (!target) {
      aim.fov = wideView();
      aim.pitch = MathUtils.clamp(aim.pitch, 12, 60);
      return;
    }
    // Over a camera picture the satellite stays where it is in the real sky.
    if (settings.picture) return;
    aim.fov = target.kind === "world" ? 22 : target.kind === "belt" ? 30 : 38;
    const show = (made: Group, isWorld: boolean) => {
      if (ticket !== loading) return disposeOf(made);
      const holding = new Group();
      holding.add(made);
      close.add(holding);
      model = { holder: holding, size: 1, isWorld };
      growth = 0;
    };
    if (target.kind === "world") return show(createWorld(target.name, sunInView), true);
    const plain = () => new Group().add(new Mesh(satelliteGeometry(), new MeshLambertMaterial({ vertexColors: true })));
    (settings.loadModel(target) ?? Promise.resolve(plain())).then(
      (made) => show(made, false),
      () => show(plain(), false),
    );
  }

  /** Works out where every satellite is, a step ahead, and moves it evenly in between. */
  function moveSatellites(frame: Frame, at: number, speed: number) {
    const { place } = settings;
    // In 5 seconds the way of a low satellite is straight to within 100 m.
    const ahead = MathUtils.clamp(Math.abs(speed) * 300, 5000, 20_000);
    const frames = new Map<number, Frame>([[at, frame]]);
    const frameOf = (moment: number) => {
      const known = frames.get(moment) ?? frameAt(place, new Date(moment));
      frames.set(moment, known);
      return known;
    };
    let trailed = 0;
    for (const one of moving) {
      if (!(at >= one.from && at <= one.to)) {
        // Different satellites take their turn at different moments, so that no frame has to do them all.
        const isNext = at > one.to && at - one.to < ahead / 2;
        const from = isNext ? one.to : at;
        const until = from + (Number.isNaN(one.from) ? Math.ceil(Math.random() * 10) * (ahead / 10) : ahead);
        one.a = isNext ? one.b : one.track.seenAt(frame, place);
        one.b = one.track.seenAt(frameOf(until), place);
        [one.from, one.to] = [from, until];
      }
      const { a, b } = one;
      const share = (at - one.from) / (one.to - one.from);
      one.now = a && b ? [a[0] + (b[0] - a[0]) * share, a[1] + (b[1] - a[1]) * share, a[2] + (b[2] - a[2]) * share] : null;
      one.sight = one.now && one.now[1] > 0 ? sight(one.track, one.now, sun.toArray()) : null;
      // Only a few leave a trail, or a sky full of them would be all lines.
      const hasTrail = one.sight !== null && trailed++ < TRAILS;
      if (!hasTrail) one.trail = [];
      if (hasTrail && !(Math.abs(at - one.trailAt) < TRAIL_STEP / 2)) {
        one.trailAt = at;
        one.trail = [];
        for (let k = 12; k >= 1; k--) {
          const was = one.track.seenAt(frameOf(at - k * TRAIL_STEP), place);
          if (was && was[1] > 0) one.trail.push(unit(was));
        }
      }
    }
  }

  /** The way of the chosen satellite across the sky, from where it rises to where it sets. */
  function drawPath(at: number) {
    const { target, place, tracks } = settings;
    const track = target?.kind === "passer" ? tracks.find(({ id }) => id === target.id) : undefined;
    if (!track) return path.set([]);
    const name = `${track.id}`;
    if (name === pathFor && Math.abs(at - pathUntil) < 5 * MINUTE) return;
    [pathFor, pathUntil] = [name, at];
    const line: Vec[] = [];
    for (let t = at - 18 * MINUTE; t <= at + 18 * MINUTE; t += 10_000) {
      const where = track.seenAt(frameAt(place, new Date(t)), place);
      if (where && where[1] > 0) line.push(unit(where));
    }
    path.set(line);
  }

  /** Lines from the phone at the foot of the picture to every satellite that is up. */
  function drawSignals(renderer: WebGLRenderer, target: Target | null, seconds: number, focus: number) {
    // As large and as low in the picture at every zoom.
    const half = Math.tan((eye.fov / 2) * MathUtils.DEG2RAD);
    const below = Math.atan((eye.shiftY + 0.56) * half) * MathUtils.RAD2DEG;
    const down = below * MathUtils.DEG2RAD;
    const from = point.set(0, -Math.sin(down), -Math.cos(down)).applyQuaternion(camera.quaternion).multiplyScalar(0.46 / half).toArray();
    let used = 0;
    for (const { track, now } of moving) {
      if (!now || now[1] <= 0 || used === SIGNALS) continue;
      const to = unit(now);
      const signal = signals[used++]!;
      const isChosen = target?.kind === "passer" && target.id === track.id;
      // Straight in space: from the hand on, ever nearer to the direction of the satellite.
      signal.set(
        Array.from({ length: SIGNAL_POINTS }, (_, i) => {
          const share = i / (SIGNAL_POINTS - 1);
          const far = share / (1.02 - share);
          return unit([from[0] + to[0] * far, from[1] + to[1] * far, from[2] + to[2] * far]);
        }),
        (i) => i / (SIGNAL_POINTS - 1),
      );
      signal.uniforms.uTime.value = seconds + used * 0.37;
      signal.uniforms.uScreen.value.copy(screen);
      signal.uniforms.uWidth.value = isChosen ? 11 : 7;
      signal.uniforms.uFade.value = isChosen ? 1.4 : target ? 0.35 - focus * 0.2 : 0.9;
    }
    for (const signal of signals.slice(used)) signal.uniforms.uFade.value = 0;
    // Who looks through the camera has the phone in the hand already.
    phone.visible = settings.picture === null;
    phone.position.set(...from);
    phone.lookAt(0, 0.05, 0);
    camera.position.set(0, 0, 0);
    renderer.clearDepth();
    camera.near = 0.1;
    camera.updateProjectionMatrix();
    camera.projectionMatrix.elements[8] = -eye.shiftX;
    camera.projectionMatrix.elements[9] = -eye.shiftY;
    camera.updateMatrixWorld();
    renderer.render(nearby, camera);
    renderer.render(hand, camera);
  }

  function directionOf(target: Target): Vec | null {
    if (target.kind === "belt") {
      const { azimuth, elevation } = look(settings.place.lat, settings.place.lon, target.position);
      return toward(azimuth, elevation);
    }
    if (target.kind === "passer") return moving.find(({ track }) => track.id === target.id)?.now ?? null;
    if (!heavens) return null;
    return target.name === "moon" ? heavens.moon.direction : heavens.planets.find(({ name }) => name === target.name)!.direction;
  }

  const project = (direction: Vec): { x: number; y: number } | null => {
    point.set(...direction).normalize().multiplyScalar(SKY).project(camera);
    if (point.z > 1 || Math.abs(point.x) > 1.02 || Math.abs(point.y) > 1.02) return null;
    return { x: ((point.x + 1) / 2) * screen.x, y: ((1 - point.y) / 2) * screen.y };
  };

  setPlace(settings.place);
  setPositions();
  {
    const middle = middleOfBelt(settings.place);
    eye.yaw = aim.yaw = azimuthOf(middle);
  }

  return {
    set(next: Settings) {
      const before = settings;
      settings = next;
      const moved = before.place.lat !== next.place.lat || before.place.lon !== next.place.lon;
      if (moved || before.allPositions !== next.allPositions) setPlace(next.place);
      else if (before.tracks !== next.tracks) setTracks();
      if (moved || before.positions !== next.positions) setPositions();
      if (!sameTarget(before.target, next.target) || (before.picture === null) !== (next.picture === null)) setTarget(next.target);
      if (moved && !next.target) {
        aim.yaw = azimuthOf(middleOfBelt(next.place));
      }
    },

    /** `at` is the moment shown, in epoch ms, `speed` how fast it passes and `seconds` the visitor's own time. `drive` is where another camera looks that this one has to agree with. */
    draw(renderer: WebGLRenderer, at: number, speed: number, seconds: number, delta: number, drive: Look | null = null) {
      renderer.getSize(screen);
      renderer.getDrawingBufferSize(drawing);
      const pixel = drawing.y / screen.y;
      const { place, layers, target, still, text } = settings;
      // On the way to another camera the drawn sky and town take the place of the phone's picture.
      const picture = drive ? null : settings.picture;

      const frame = frameAt(place, new Date(at));
      const back = (v: Vec): Vec => {
        const [x, y, z] = frame.turn;
        return [x[0] * v[0] + y[0] * v[1] + z[0] * v[2], x[1] * v[0] + y[1] * v[1] + z[1] * v[2], x[2] * v[0] + y[2] * v[1] + z[2] * v[2]];
      };
      if (!heavens || !among || !(Math.abs(at - heavensAtTime) < 5 * MINUTE)) {
        heavens = heavensAt(frame);
        heavensAtTime = at;
        among = { sun: back(heavens.sun), moon: back(heavens.moon.direction), planets: heavens.planets.map((planet) => back(planet.direction)) };
      } else {
        const places = among;
        heavens = {
          sun: turnToSky(frame, places.sun),
          moon: { ...heavens.moon, direction: turnToSky(frame, places.moon) },
          planets: heavens.planets.map((planet, i) => ({ ...planet, direction: turnToSky(frame, places.planets[i]!) })),
        };
      }
      sun.set(...heavens.sun);
      const height = elevationOf(heavens.sun);
      moveSatellites(frame, at, speed);
      drawPath(at);

      // The camera.
      age += delta;
      const jump = still ? 1 : closer(delta, target || hasTurned ? 3.2 : 3.2 * MathUtils.smoothstep(age, 0.9, 5));
      const wanted = target && directionOf(target);
      const isUp = wanted !== null && elevationOf(wanted) > 0;
      if (isFollowing && wanted) {
        aim.yaw = azimuthOf(wanted);
        aim.pitch = Math.max(6, elevationOf(wanted));
      }
      if (drive) {
        [eye.yaw, eye.pitch, eye.fov] = [drive.azimuth, drive.elevation, drive.fov];
        // From here on it goes by itself, to the usual height unless it follows something.
        [aim.yaw, aim.pitch, aim.fov] = [drive.azimuth, restingPitch(), wideView()];
        age = 5;
      }
      eye.yaw += drive ? 0 : turnBetween(eye.yaw, aim.yaw) * jump;
      eye.pitch += drive ? 0 : (aim.pitch - eye.pitch) * jump;
      eye.fov += drive ? 0 : (aim.fov - eye.fov) * jump;
      const isHeld = held !== null && !drive;
      if (held && !drive) {
        const wantedTurn = spin.setFromAxisAngle(UP, -corrected * MathUtils.DEG2RAD).multiply(held);
        heldNow.slerp(wantedTurn, closer(delta, HELD_PACE));
        const [x, y, z] = point.set(0, 0, -1).applyQuaternion(heldNow).toArray();
        [eye.yaw, eye.pitch] = [azimuthOf([x, y, z]), elevationOf([x, y, z])];
      }
      if (picture) eye.fov = pictureFov(picture, { width: screen.x, height: screen.y }, closeness);
      // The other camera looks straight ahead. It takes over before the picture of this one has faded.
      const [shiftX, shiftY] = drive || picture ? [0, 0] : [settings.middle, !target ? 0 : settings.card === "bottom" ? 0.12 : -0.1];
      const slide = drive && !still ? closer(delta, 9) : jump;
      eye.shiftX += (shiftX - eye.shiftX) * slide;
      eye.shiftY += (shiftY - eye.shiftY) * slide;
      const shift = (one: PerspectiveCamera) => {
        one.aspect = screen.x / screen.y;
        one.updateProjectionMatrix();
        one.projectionMatrix.elements[8] = -eye.shiftX;
        one.projectionMatrix.elements[9] = -eye.shiftY;
        one.projectionMatrixInverse.copy(one.projectionMatrix).invert();
      };
      camera.fov = eye.fov;
      if (isHeld) camera.quaternion.copy(heldNow);
      else camera.rotation.set(eye.pitch * MathUtils.DEG2RAD, -eye.yaw * MathUtils.DEG2RAD, 0);
      camera.position.set(0, 0, 0);
      [camera.near, camera.far] = [1, 400];
      shift(camera);
      camera.updateMatrixWorld();

      // The sky.
      drawnShare += ((settings.drawn ? 1 : 0) - drawnShare) * (still ? 1 : closer(delta, 3));
      const isFocused = target ? growth : 0;
      const daylight = MathUtils.smoothstep(height, -12, 0);
      const { uniforms } = dome;
      dome.mesh.visible = picture === null;
      horizon.uniforms.uScreen.value.copy(screen);
      horizon.uniforms.uWidth.value = 4;
      horizon.uniforms.uFade.value = picture ? 0.8 : 0;
      uniforms.uUnproject.value.copy(camera.projectionMatrixInverse);
      uniforms.uTurnCamera.value.setFromMatrix4(camera.matrixWorld);
      uniforms.uSun.value.copy(sun);
      uniforms.uMoon.value.set(...heavens.moon.direction);
      uniforms.uMoonLight.value = heavens.moon.lit * MathUtils.smoothstep(heavens.moon.direction[1], 0, 0.3);
      uniforms.uDrawn.value = Math.max(drawnShare, isFocused);
      uniforms.uMilky.value = 1.5 * drawnShare * (1 - daylight) * (layers.stars ? 1 : 0);
      const [tx, ty, tz] = frame.turn;
      uniforms.uToStars.value.set(tx[0], ty[0], tz[0], tx[1], ty[1], tz[1], tx[2], ty[2], tz[2]);
      heavenly.matrix.copy(new Matrix4().set(tx[0], tx[1], tx[2], 0, ty[0], ty[1], ty[2], 0, tz[0], tz[1], tz[2], 0, 0, 0, 0, 1));
      heavenly.matrixWorldNeedsUpdate = true;

      // A star is lost in a bright sky, and in a large city also in a dark one.
      const eyeLimit = height > 0 ? -6 : MathUtils.lerp(4.6, -2, daylight);
      const faintest = MathUtils.lerp(eyeLimit, MathUtils.lerp(6, 4, daylight), drawnShare);
      const starFade = layers.stars || drawnShare < 0.5 ? MathUtils.lerp(1, MathUtils.lerp(1, picture ? 0 : 0.4, daylight), drawnShare) : 0;
      const zoom = Math.sqrt(60 / eye.fov);
      if (stars) {
        stars.uniforms.uScale.value = pixel * Math.min(zoom, 1.5);
        stars.uniforms.uFaintest.value = faintest + (zoom - 1) * drawnShare;
        stars.uniforms.uFade.value = starFade;
        stars.uniforms.uTime.value = seconds;
        stars.uniforms.uTwinkle.value = still ? 0 : 1;
      }
      if (figures) (figures.material as Material).opacity = drawnShare * (layers.stars ? 1 : 0) * MathUtils.lerp(0.34, picture ? 0 : 0.16, daylight);

      // The real Moon is in the camera picture; there is only a mark on it.
      moon.mesh.visible = picture === null;
      moon.mesh.position.set(...heavens.moon.direction).multiplyScalar(SKY);
      moon.mesh.lookAt(0, 0, 0);
      // The Moon's own north is close to the pole of the sky.
      moon.mesh.up.set(tx[2], ty[2], tz[2]);
      moon.uniforms.uSun.value.copy(sun);
      const isMoonModel = target?.kind === "world" && target.name === "moon";
      moon.uniforms.uFade.value = MathUtils.lerp(1, 0.55, daylight) * MathUtils.smoothstep(heavens.moon.direction[1], -0.01, 0.02) * (isMoonModel ? 1 - growth : 1);

      const beltShare = drawnShare * (layers.belt ? 1 : 0);
      for (const ribbon of [belt, path, ...trails]) {
        ribbon.uniforms.uScreen.value.copy(screen);
        ribbon.uniforms.uTime.value = still ? 0 : seconds;
      }
      belt.uniforms.uWidth.value = 7;
      belt.uniforms.uFade.value = beltShare * 0.75;
      path.uniforms.uWidth.value = 5;
      path.uniforms.uFade.value = target?.kind === "passer" ? 0.65 : 0;

      // The lights that move.
      clickable = [];
      const names: Label[] = [];
      glints.uniforms.uScale.value = pixel;
      glints.begin();
      const hides = (at_: Target) => (sameTarget(at_, target) && model ? 1 - growth * 0.85 : 1);
      if (beltShare > 0.01) {
        for (const { position, count, direction } of beltPoints) {
          const one: Target = { kind: "belt", position };
          const isChosen = sameTarget(one, target);
          const pulse = still ? 1 : 0.85 + 0.15 * Math.sin(seconds * 1.7 + position * 5);
          const strength = beltShare * pulse * (isChosen ? 1.2 : 0.85) * hides(one);
          glints.add(direction, isChosen ? TINTS.chosen : TINTS.belt, strength, (isChosen ? 46 : 20 + Math.min(count, 6) * 1.6) * Math.min(zoom, 1.4), isChosen ? 1 : 0.35);
          clickable.push({ target: one, direction, reach: 22 });
          names.push({ key: `b${position}`, text: text.position(position), direction, weight: isChosen ? 100 : count, tone: isChosen ? "chosen" : "mark", gap: isChosen ? 18 : 10 });
        }
      }
      let trail = 0;
      for (const { track, now, sight: seen, trail: line } of moving) {
        if (!now || !seen) continue;
        const state = visibilityOf(track, seen, height);
        const canSee = state === "visible" || state === "low";
        const share = Math.max(canSee && (seen.magnitude ?? 3) < eyeLimit + 0.5 ? 1 : 0, drawnShare * (layers.passers ? 1 : 0));
        if (share < 0.01) continue;
        const one: Target = { kind: "passer", id: track.id };
        const famous = famousName(track.id);
        const isChosen = sameTarget(one, target);
        const bright = seen.isLit ? 1 : 0.75;
        const size = isChosen ? 50 : famous ? 46 : 22;
        const direction = unit(now);
        glints.add(direction, isChosen ? TINTS.chosen : !seen.isLit ? TINTS.shade : famous ? TINTS.station : TINTS.lit, share * bright * hides(one), size, seen.isLit ? (famous || isChosen ? 1 : 0.6) : 0);
        clickable.push({ target: one, direction, reach: famous ? 34 : 26 });
        if (famous || isChosen || eye.fov < 46) {
          names.push({ key: `p${track.id}`, text: text.passer(track), direction, weight: isChosen ? 101 : famous ? 60 : 8, tone: isChosen ? "chosen" : "mark", gap: 16 });
        }
        if (line.length > 0 && trail < TRAILS) {
          const ribbon = trails[trail++]!;
          ribbon.set([...line, direction], (i) => (i + 1) / (line.length + 1));
          ribbon.uniforms.uWidth.value = famous || isChosen ? 5 : 3.2;
          ribbon.uniforms.uFade.value = share * (seen.isLit ? 0.6 : 0.25);
        }
      }
      for (; trail < TRAILS; trail++) trails[trail]!.uniforms.uFade.value = 0;
      for (const { name, direction, magnitude } of heavens.planets) {
        if (direction[1] < 0.01) continue;
        const share = Math.max(magnitude < eyeLimit + 0.5 ? 1 : 0, drawnShare * (layers.stars ? 1 : 0) * MathUtils.lerp(1, 0.6, daylight));
        if (share < 0.01) continue;
        const one: Target = { kind: "world", name };
        glints.add(direction, PLANET_TINTS[name], share * hides(one), MathUtils.clamp(30 - magnitude * 4.5, 16, 50), 0.35);
        clickable.push({ target: one, direction, reach: 26 });
        names.push({ key: name, text: text.world(name), direction, weight: sameTarget(one, target) ? 100 : 40, tone: sameTarget(one, target) ? "chosen" : "quiet", gap: 14 });
      }
      if (picture) {
        // By these two the visitor sees whether the compass is right.
        if (heavens.sun[1] > 0) {
          glints.add(heavens.sun, TINTS.sun, 1.2, 60, 1);
          names.push({ key: "sun", text: text.sun, direction: heavens.sun, weight: 90, tone: "mark", gap: 22 });
        }
        if (heavens.moon.direction[1] > 0) glints.add(heavens.moon.direction, TINTS.moon, 1, 44, 1);
      }
      if (heavens.moon.direction[1] > 0) {
        const one: Target = { kind: "world", name: "moon" };
        const { direction } = heavens.moon;
        const radius = ((0.26 * MOON_ENLARGED) / eye.fov) * screen.y;
        clickable.push({ target: one, direction, reach: Math.max(28, radius + 8) });
        names.push({ key: "moon", text: text.world("moon"), direction, weight: sameTarget(one, target) ? 100 : 50, tone: sameTarget(one, target) ? "chosen" : "quiet", gap: radius + 8 });
      }
      glints.end();
      if (starFade > 0) {
        for (const [name, [ra, dec]] of Object.entries(NAMED_STARS)) {
          if (faintest < 2 || (picture && daylight > 0.7)) break;
          names.push({ key: name, text: text.star(name as StarName), direction: turnToSky(frame, starVector(ra, dec)), weight: 5, tone: "quiet", gap: 8 });
        }
      }
      if (drawnShare > 0.5 && layers.stars && eye.fov > 24 && !(picture && daylight > 0.7)) {
        for (const [name, [ra, dec]] of Object.entries(NAMED_FIGURES)) {
          names.push({ key: name, text: text.figure(name as FigureName), direction: turnToSky(frame, starVector(ra, dec)), weight: 4, tone: "quiet", gap: -12 });
        }
      }
      for (const azimuth of WINDS) {
        names.push({ key: `w${azimuth}`, text: text.wind(azimuth), direction: toward(azimuth, 1.5), weight: azimuth % 90 ? 70 : 80, tone: "wind", gap: 0 });
      }

      renderer.autoClear = false;
      renderer.clear();
      renderer.render(backdrop, camera);

      if (!picture) {
        city.move(still ? 0 : seconds);
        city.light(sun, height, Math.max(drawnShare * 0.8, isFocused));
        camera.position.set(0, EYE, 0);
        [camera.near, camera.far] = [0.2, 3000];
        shift(camera);
        renderer.clearDepth();
        renderer.render(city.scene, camera);
      }
      camera.position.set(0, 0, 0);
      [camera.near, camera.far] = [1, 400];
      shift(camera);
      camera.updateMatrixWorld();

      if (settings.hasSignals) drawSignals(renderer, target, still ? 0 : seconds, isFocused);

      if (model) {
        const hasArrived = still || !wanted || angleBetween(toward(eye.yaw, eye.pitch), isUp ? wanted : toward(aim.yaw, aim.pitch)) < 9;
        if (hasArrived) growth += (1 - growth) * (still ? 1 : closer(delta, 2.6));
        lens.fov = 30;
        shift(lens);
        sunInView.copy(sun).transformDirection(new Matrix4().copy(camera.matrixWorld).invert());
        // A model lit only from behind would be a black shape, so the light keeps a little to the front.
        const light = sunInView.clone();
        if (!model.isWorld) light.setZ(Math.max(light.z, 0.25)).normalize();
        key.position.copy(light).multiplyScalar(5);
        const chosen = target?.kind === "passer" ? moving.find(({ track }) => track.id === target.id) : null;
        key.intensity = chosen?.sight && !chosen.sight.isLit ? 0.5 : 3;
        const tall = 2 * 4 * Math.tan(15 * MathUtils.DEG2RAD);
        const room = settings.card === "bottom" ? Math.min(tall * lens.aspect * 0.98, tall * 0.5) : Math.min(tall * 0.76, tall * lens.aspect * 0.6);
        model.holder.scale.setScalar(Math.max(0.001, room * growth * (model.isWorld ? 0.9 : 1)));
        const turn = still ? 0.6 : seconds * (model.isWorld ? 0.05 : 0.22);
        model.holder.rotation.set(0.38, model.isWorld ? Math.sin(turn) * 0.5 : turn + (1 - growth) * 3, model.isWorld ? 0.2 : 0.42);
        renderer.clearDepth();
        renderer.render(close, lens);
      }

      const isOutside = picture !== null && wanted !== null && isUp && project(wanted) === null;
      if (isOutside) {
        point.set(...wanted).applyQuaternion(spin.copy(camera.quaternion).invert());
        pointer.draw(Math.atan2(point.x, point.y), angleBetween(wanted, toward(eye.yaw, eye.pitch)), Math.min(screen.x, screen.y) / 2 - 28);
      } else pointer.draw(null, 0, 0);

      // The names wait until the model has its place.
      const isCrowded = !isTall() && names.length > 0;
      const wideLimit = eye.fov > 46 ? (isCrowded ? 9 : 5) : 99;
      let marks = 0;
      const chosenNames = names.sort((a, b) => b.weight - a.weight).filter((name) => {
        if (name.tone === "chosen") return growth < 0.4;
        if (isFocused > 0.3) return false;
        if (name.tone === "wind") return true;
        if (!layers.names || name.direction[1] < 0.03) return false;
        if (!name.key.startsWith("b")) return true;
        return project(name.direction) !== null && marks++ < wideLimit * 2;
      });
      labels.draw(chosenNames, project, screen.x, screen.y, isTall() ? [92, hasTurned ? 190 : 250] : [72, 110]);
      return { height };
    },

    /** The nearest thing to a point on the screen, in CSS pixels. */
    pick(x: number, y: number): Target | null {
      let best: Target | null = null;
      let nearest = Infinity;
      for (const { target, direction, reach } of clickable) {
        const at = project(direction);
        if (!at) continue;
        const away = Math.hypot(at.x - x, at.y - y);
        if (away < reach && away < nearest) [best, nearest] = [target, away];
      }
      return best;
    },
    /** Turns the view by pixels, as if the sky itself were dragged. */
    drag(dx: number, dy: number) {
      isFollowing = false;
      hasTurned = true;
      const perPixel = eye.fov / screen.y;
      const across = (dx * perPixel) / Math.max(0.35, Math.cos(eye.pitch * MathUtils.DEG2RAD));
      if (held) {
        // Phones know well which way is down, but not so well where north is.
        corrected -= across;
        return;
      }
      aim.yaw -= across;
      aim.pitch = MathUtils.clamp(aim.pitch + dy * perPixel, -28, 89);
      [eye.yaw, eye.pitch] = [aim.yaw, aim.pitch];
    },
    turn(yaw: number, pitch: number) {
      if (held) {
        corrected += yaw;
        return;
      }
      isFollowing = false;
      hasTurned = true;
      aim.yaw += yaw;
      aim.pitch = MathUtils.clamp(aim.pitch + pitch, -28, 89);
    },
    zoom(by: number) {
      if (settings.picture) closeness = MathUtils.clamp(closeness / by, 1, CLOSEST);
      else aim.fov = MathUtils.clamp(aim.fov * by, 12, 85);
    },
    /** Follows a phone held up to the sky. Null lets go of it. */
    hold(hold: Hold | null) {
      hasTurned = true;
      if (!hold) {
        if (!held) return;
        held = null;
        corrected = 0;
        aim.yaw = eye.yaw;
        aim.pitch = MathUtils.clamp(eye.pitch, 6, 89);
        return;
      }
      if (!held) heldNow.copy(camera.quaternion);
      const [right, up, back] = [hold.right, hold.up, hold.back].map((axis) => new Vector3(...axis)) as [Vector3, Vector3, Vector3];
      held = (held ?? new Quaternion()).setFromRotationMatrix(new Matrix4().makeBasis(right, up, back));
    },
    /** How much the camera picture is enlarged. */
    closeness: () => closeness,
    /** The first view, once the size of the picture is known. */
    rest(renderer: WebGLRenderer) {
      renderer.getSize(screen);
      eye.fov = aim.fov = wideView();
      aim.pitch = restingPitch();
      if (settings.target) setTarget(settings.target);
    },
    setTarget,
    look: (): Look => ({ azimuth: MathUtils.euclideanModulo(eye.yaw, 360), elevation: Math.max(-28, eye.pitch), fov: eye.fov }),
    setLandmark(model_: Group | null, height = 0, width = 0) {
      city.clearLandmark();
      if (model_) city.place(model_, height, width, settings.place, landmarkAzimuth(azimuthOf(middleOfBelt(settings.place)), isTall()));
    },
    async load() {
      const read = async (name: string) => {
        const response = await fetch(`/sky/${name}.bin`);
        if (!response.ok) throw new Error(String(response.status));
        return new Int16Array(await response.arrayBuffer());
      };
      const [starData, figureData] = await Promise.all([read("stars"), read("figures")]);
      stars = createStars(starData);
      figures = createFigures(figureData);
      heavenly.add(stars.points, figures);
    },
    warmUp: (renderer: WebGLRenderer) => Promise.all([renderer.compileAsync(backdrop, camera), renderer.compileAsync(city.scene, camera)]),
    dispose() {
      loading++;
      labels.clear();
      pointer.draw(null, 0, 0);
      dropModel();
      for (const scene of [backdrop, city.scene, close, hand, nearby]) disposeOf(scene);
    },
  };
}

export type SkyView = ReturnType<typeof createSkyView>;

export function disposeOf(root: Group | Scene) {
  root.traverse((object) => {
    const { geometry, material } = object as Partial<Mesh>;
    geometry?.dispose();
    for (const one of [material ?? []].flat() as (Material & Partial<Record<"map" | "bumpMap" | "emissiveMap", Texture | null>>)[]) {
      for (const map of [one.map, one.bumpMap, one.emissiveMap]) map?.dispose();
      one.dispose();
    }
  });
}
