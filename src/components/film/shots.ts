import { MathUtils, Matrix4, Vector3 } from "three";
import { look, ORBIT_RADIUS, ORBIT_RADIUS_KM } from "@/lib/look";
import { landmarkFor } from "@/models/landmarks";
import { onGlobe } from "../globe/geometry";
import { LANDING, TIMES } from "./chapters";

/*
 * The film is one camera move from a rooftop to the satellites and back into the signal. Everything in it
 * stands around the visitor's home: x is east, y is up, z is south, and the Earth's radius is 1.
 */

const EARTH_RADIUS_KM = ORBIT_RADIUS_KM / ORBIT_RADIUS;
/** One metre in the units of the film. */
export const METRE = 1 / (EARTH_RADIUS_KM * 1000);

type Point = { lat: number; lon: number };

const TEHRAN: Point = { lat: 35.6892, lon: 51.389 };
const FAVOURITE = 42;
const HIGH_ENOUGH = 15;

/** The satellite of the film: 42°E where it stands well above the horizon, otherwise the highest known one. */
export function filmSatellite(place: Point, positions: readonly number[]): number {
  if (look(place.lat, place.lon, FAVOURITE).elevation > HIGH_ENOUGH) return FAVOURITE;
  let best = place.lon;
  let highest = 0;
  for (const position of positions) {
    const { elevation } = look(place.lat, place.lon, position);
    if (elevation > highest) [best, highest] = [position, elevation];
  }
  return best;
}

export type View = { eye: Vector3; focus: Vector3; up: Vector3; fov: number };
type Shot = { focus: Vector3; direction: Vector3; distance: number; up: Vector3; fov: number };

/** The unit vector for a direction in the sky over the home. */
export function toward(azimuth: number, elevation: number): Vector3 {
  const [a, e] = [azimuth * MathUtils.DEG2RAD, elevation * MathUtils.DEG2RAD];
  return new Vector3(Math.sin(a) * Math.cos(e), Math.sin(e), -Math.cos(a) * Math.cos(e));
}

const CENTRE_TO_HOME = new Vector3(0, 1, 0);

export type Stage = ReturnType<typeof setStage>;

/** Where things stand for a home and a satellite, which is the film's own choice unless `chosen` can be seen. */
export function setStage(home: Point | null, positions: readonly number[] = [], chosen: number | null = null) {
  // On a pole there is no south to face, and no geostationary satellite to see.
  const place = home && Math.abs(home.lat) < 75 ? home : TEHRAN;
  const usual = filmSatellite(place, positions);
  const satellite = chosen !== null && look(place.lat, place.lon, chosen).elevation > 0 ? chosen : usual;
  const up = onGlobe(place.lat, place.lon);
  const lon = place.lon * MathUtils.DEG2RAD;
  const east = new Vector3(-Math.sin(lon), 0, -Math.cos(lon));
  const south = east.clone().cross(up);
  /** Turns the axes of the globe scene into those of the film. */
  const turn = new Matrix4().makeBasis(east, up, south).transpose();
  const back = turn.clone().transpose();
  const fromGlobe = (point: Vector3) => point.clone().applyMatrix4(turn).sub(CENTRE_TO_HOME);
  const toGlobe = (point: Vector3) => point.clone().add(CENTRE_TO_HOME).applyMatrix4(back);
  const north = new Vector3(0, 1, 0).applyMatrix4(turn);
  const target = fromGlobe(onGlobe(0, satellite, ORBIT_RADIUS));
  const { azimuth, elevation } = look(place.lat, place.lon, satellite);
  // The camera stands to one side of where the dishes usually look, so that their bowls and arms can be read.
  // It stays there for every satellite, and so does the sunset behind it.
  const cameraAzimuth = look(place.lat, place.lon, usual).azimuth - 40;
  return {
    place,
    /** The building that stands behind the roofs, in the cities that have one. */
    landmark: home && landmarkFor(home),
    satellite,
    turn,
    back,
    fromGlobe,
    toGlobe,
    north,
    target,
    dish: { azimuth, elevation },
    cameraAzimuth,
    // Just below the horizon, at the edge of the first picture.
    sun: toward(cameraAzimuth + 180 - 24, -5),
  };
}

const HOME = new Vector3(0, 6.2 * METRE, 0);

/** How high the landmark of a city stands over the roofs, as an angle. */
const LANDMARK_ANGLE = 14 * MathUtils.DEG2RAD;
/** The widest angle a landmark takes, so that a narrow screen still holds most of it. */
const LANDMARK_WIDTH = 0.5;

/**
 * Where a landmark stands, in metres, and how much it is enlarged. A tower keeps its true size and stands
 * as far away as it has to. What is low would hide behind the houses, so it is enlarged just beyond them.
 */
export function placeLandmark(stage: Stage, { height, width }: { height: number; width: number }) {
  const beyond = 520 + width / 2;
  const away = Math.max(beyond, height / Math.tan(LANDMARK_ANGLE));
  const scale = Math.max(1, Math.min((away * Math.tan(LANDMARK_ANGLE)) / height, (away * LANDMARK_WIDTH) / width));
  const at = toward(stage.cameraAzimuth + 184, 0).multiplyScalar(away);
  // Out of sight behind the last roofs, what is low also stands a little higher.
  if (scale > 1) at.y = away * 0.02;
  return { at, scale };
}

function shotsOf(stage: Stage, aspect: number): [number, Shot][] {
  const { cameraAzimuth, north, target, place, satellite, fromGlobe } = stage;
  const level = new Vector3(0, 1, 0);
  // Where a landmark stands on the horizon, the camera looks up a little more to it from the same place.
  const lookUp = stage.landmark ? (aspect < 0.85 ? 14 : 9.5) : 0;
  const fromRoof = (azimuth: number, elevation: number, distance: number): Shot => {
    const eye = HOME.clone().addScaledVector(toward(azimuth, elevation), distance * METRE);
    const direction = toward(azimuth, elevation - lookUp);
    return { focus: eye.addScaledVector(direction, -distance * METRE), direction, distance: distance * METRE, up: level, fov: 40 };
  };
  // A narrow screen needs more distance to hold the same width.
  const widen = Math.max(1, 1 / aspect);
  const between = MathUtils.euclideanModulo(satellite - place.lon + 180, 360) - 180;
  const above = place.lat < 0 ? -1 : 1;
  const fromEarth = (lat: number, lon: number) => onGlobe(lat, lon).applyMatrix4(stage.turn);

  const middle = fromGlobe(onGlobe(0, place.lon + between * 0.6, aspect < 1 ? 3.3 : 2.4));
  const side = between > 0 ? -1 : 1;
  const orbit = { focus: middle, up: north, fov: 38 };
  const ray = target.clone().negate().normalize();
  const across = ray.clone().cross(north).normalize().multiplyScalar(side);
  // On a narrow screen the wave runs away from the viewer; on a wide one it crosses the picture.
  const turnAway = MathUtils.lerp(27, 62, MathUtils.smoothstep(aspect, 0.6, 1.5)) * MathUtils.DEG2RAD;
  const beside = (angle: number, height: number) =>
    ray
      .clone()
      .multiplyScalar(-Math.cos(angle))
      .addScaledVector(across, Math.sin(angle))
      .addScaledVector(north, height * above)
      .normalize();
  const along = (distance: number) => target.clone().addScaledVector(ray, distance);

  return [
    [0, fromRoof(cameraAzimuth, 9, 35)],
    [TIMES.zoomOut, fromRoof(cameraAzimuth + 9, 11, 29)],
    [TIMES.orbit, { ...orbit, direction: fromEarth(20 * above, place.lon + side * 34), distance: 11.5 * widen }],
    [TIMES.dive, { ...orbit, direction: fromEarth(17 * above, place.lon + side * 46), distance: 10.6 * widen }],
    [TIMES.signal, { focus: along(aspect < 1 ? 0.9 : 1.35), direction: beside(turnAway * 0.8, 0.3), distance: 3.5 * widen ** 0.6, up: north, fov: 40 }],
    [TIMES.end, { focus: along(aspect < 1 ? 1.1 : 1.65), direction: beside(turnAway, 0.24), distance: 3.8 * widen ** 0.6, up: north, fov: 40 }],
  ];
}

const mix = MathUtils.lerp;

/** Turns one unit vector into another at an even speed. */
function turnBetween(a: Vector3, b: Vector3, amount: number): Vector3 {
  const angle = a.angleTo(b);
  if (angle < 1e-4) return b.clone();
  return a
    .clone()
    .multiplyScalar(Math.sin((1 - amount) * angle) / Math.sin(angle))
    .addScaledVector(b, Math.sin(amount * angle) / Math.sin(angle));
}

const FLIGHT_FOCUS = 1.4;

/**
 * A view on the way from one to another. Distances run from metres to tens of thousands of kilometres,
 * so they change by factors, not by steps.
 */
export function blendViews(from: View, to: View, amount: number): View {
  if (amount <= 0) return from;
  if (amount >= 1) return to;
  const [start, end] = [from.eye.distanceTo(from.focus), to.eye.distanceTo(to.focus)];
  let distance = start * (end / start) ** amount;
  const factor = end / start;
  // A camera that comes closer has to turn to its goal while it is still far, and one that leaves, late.
  const reached = factor > 4 || factor < 0.25 ? (distance - start) / (end - start) : amount;
  const focus = from.focus.clone().lerp(to.focus, factor > 4 ? reached ** FLIGHT_FOCUS : reached);
  // Between two near things that are far apart, it steps back on the way. A way up or down needs no such step.
  const apart = from.focus.distanceTo(to.focus);
  distance += Math.sin(Math.PI * amount) * Math.max(0, apart - Math.max(start, end)) * 0.8 * Math.min(factor, 1 / factor);
  const direction = turnBetween(
    from.eye.clone().sub(from.focus).normalize(),
    to.eye.clone().sub(to.focus).normalize(),
    amount,
  );
  const eye = focus.clone().addScaledVector(direction.normalize(), distance);

  // The straight way can lead through the Earth. Then the camera goes over it.
  const floor = Math.min(0.15 * distance, 0.6) * Math.sin(Math.PI * amount);
  const height = altitudeKm(eye) / EARTH_RADIUS_KM;
  if (height < floor) {
    const outward = eye.clone().add(CENTRE_TO_HOME);
    if (outward.lengthSq() < 1e-6) outward.set(0, 1, 0);
    eye.copy(outward.setLength(1 + floor)).sub(CENTRE_TO_HOME);
  }
  return { focus, eye, up: turnBetween(from.up, to.up, amount).normalize(), fov: mix(from.fov, to.fov, amount) };
}

/** High over the middle between a home and another city. */
export function overview(stage: Stage, other: Point): View {
  const [here, there] = [onGlobe(stage.place.lat, stage.place.lon), onGlobe(other.lat, other.lon)];
  const middle = here.clone().add(there);
  // Opposite cities have no middle.
  if (middle.length() < 0.2) middle.add(new Vector3(1, 0, 0));
  middle.y = MathUtils.clamp(middle.y, -0.7, 0.7);
  middle.normalize();
  const eye = middle.clone().multiplyScalar(2.6 + here.distanceTo(there));
  return { focus: stage.fromGlobe(middle), eye: stage.fromGlobe(eye), up: stage.north.clone(), fov: 38 };
}

/** The farthest the camera goes by itself, so that everything still fits between it and the stars. */
const MAX_DISTANCE = 45;

/** Where the large satellite stands, on the axes of the globe. */
export type Spot = {
  at: Vector3;
  /** Its size. Close to the Earth it has to be smaller, or it would stick in the ground. */
  size: number;
  /** Its degrees along the belt, or null on another orbit. */
  position: number | null;
  /** Stays the same while the satellite moves. */
  id: string;
  /** Where it flies to, for one that is seen moving over the ground, or null for one that stands still. */
  heading: Vector3 | null;
};
export const spotOnBelt = (position: number): Spot => ({
  at: onGlobe(0, position, ORBIT_RADIUS),
  size: 1,
  position,
  id: `belt:${position}`,
  heading: null,
});
export const spotAt = (at: Vector3, id: string, heading: Vector3 | null = null): Spot => ({
  at,
  size: Math.min(1, (at.length() - 1) * 0.55),
  position: null,
  id,
  heading,
});

/** What the globe shows while the visitor looks around. */
export type Goal = {
  place: Point | null;
  satellite: Spot | null;
  isClose: boolean;
  /** How far from the centre of the Earth the orbits go that the view is about, or null for the belt. */
  reach: number | null;
};
/** How far the visitor turned and moved the camera from there: radians, and a factor for the distance. */
export type Turned = { yaw: number; pitch: number; zoom: number };

/** How far the camera is above the level of a moving satellite, in radians, and how far beside its path. */
const CHASE = { above: 0.72, beside: 0.45 };
/** The farthest that the camera follows from, in Earth radii: the whole orbit of a low satellite fits in the picture. */
const FARTHEST_CHASE = 5;
/** As far as the visitor can move away from a view, see `Turned`. */
const MOST_ZOOM = 2.2;

/**
 * From behind and above a satellite that flies over the ground, so that the Earth runs through under it.
 * Farther away, the satellite stays in the middle and the camera sees more and more of its orbit.
 */
function chaseView(stage: Stage, { at, size, heading }: Spot & { heading: Vector3 }, widen: number, turned: Turned): View {
  const outward = at.clone().normalize();
  const side = heading.clone().cross(outward).normalize();
  const forward = outward.clone().cross(side);
  const [above, around] = [MathUtils.clamp(CHASE.above + turned.pitch, 0.05, 1.5), Math.PI + CHASE.beside + turned.yaw];
  const direction = outward
    .clone()
    .multiplyScalar(Math.sin(above))
    .addScaledVector(forward, Math.cos(above) * Math.cos(around))
    .addScaledVector(side, Math.cos(above) * Math.sin(around));
  const close = 2.6 * size * widen ** 0.5;
  const farther = Math.max(1, FARTHEST_CHASE * at.length() * widen / close) ** (1 / Math.log(MOST_ZOOM));
  const distance = turned.zoom > 1 ? close * farther ** Math.log(turned.zoom) : close * turned.zoom;
  const eye = at.clone().addScaledVector(direction, distance);
  const floor = 1 + (at.length() - 1) * 0.3;
  if (eye.length() < floor) eye.setLength(floor);
  return { focus: stage.fromGlobe(at), eye: stage.fromGlobe(eye), up: outward.applyMatrix4(stage.turn), fov: 38 };
}

/** How near to a point on the ground the camera comes, in Earth radii: about 27 km. */
const CLOSEST = 0.0043;
/** How far the camera leans back there, so that the mountains stand up. */
const LEANING = 58 * MathUtils.DEG2RAD;

/** Where the view for a goal starts, before the visitor turns it. */
function startOf(aspect: number, { place, satellite, isClose, reach }: Goal) {
  const widen = Math.max(1, 1 / aspect);
  const above = place && place.lat < 0 ? -1 : 1;
  let focus: Vector3;
  let direction: Vector3;
  let distance: number;
  let floor = 1.25;
  if (isClose && satellite !== null) {
    const { at, size, position } = satellite;
    const side = place && position !== null && MathUtils.euclideanModulo(position - place.lon + 180, 360) - 180 > 0 ? -1 : 1;
    const outward = at.clone().normalize();
    const east = new Vector3(0, 1, 0).cross(outward).normalize();
    focus = at.clone().addScaledVector(outward, -0.12 * size);
    // Low over the Earth the camera looks along the ground, so that its edge stays in the picture.
    const lift = MathUtils.lerp(0.3, 1.05, MathUtils.smoothstep(at.length(), 1.1, 2.5));
    direction = outward.clone().multiplyScalar(lift).addScaledVector(east, 0.6 * side).addScaledVector(outward.clone().cross(east), 0.24 * above).normalize();
    distance = 2.3 * size * widen ** 0.5;
    floor = Math.min(floor, 1 + (at.length() - 1) * 0.6);
  } else if (reach !== null || (satellite && satellite.position === null)) {
    focus = new Vector3();
    direction = onGlobe(24 * above, (place?.lon ?? 51) + 24);
    distance = Math.min(MAX_DISTANCE, 3.5 * (reach ?? satellite!.at.length()) * widen);
  } else if (satellite === null) {
    // Every orbit, with the city on the side of the viewer.
    focus = new Vector3();
    direction = onGlobe(24 * above, (place?.lon ?? 51) + 29);
    distance = 15.5 * widen ** 0.6;
  } else {
    // From beside the line between the city and the satellite, so that it is not seen end on.
    const position = satellite?.position ?? null;
    const start = place?.lon ?? position!;
    const between = position === null ? 0 : MathUtils.euclideanModulo(position - start + 180, 360) - 180;
    const middle = start + between * 0.6;
    focus = onGlobe(0, middle, 2.6);
    direction = onGlobe(22 * above, middle + (between > 0 ? -1 : 1) * 54);
    distance = 11 * widen;
  }

  return { focus, direction, distance, floor };
}

const latLonOf = (direction: Vector3) => ({ lat: Math.asin(direction.y), lon: Math.atan2(-direction.z, direction.x) });
const STEEPEST = 1.45;
/** Whether the view turns around the middle of the Earth, and so can go down to the ground. */
export const isOverGround = ({ satellite, isClose, reach }: Goal) => !(isClose && satellite) && (satellite === null || reach !== null || satellite.position === null);

/** How far the visitor can zoom from the start of a view, and how much slower the ground passes when it is near. */
export function reachOfZoom(aspect: number, goal: Goal) {
  if (!isOverGround(goal)) return { nearest: 0.18, farthest: MOST_ZOOM, paceAt: () => 1 };
  const height = startOf(aspect, goal).distance - 1;
  return { nearest: CLOSEST / height, farthest: MOST_ZOOM, paceAt: (zoom: number) => Math.min(1, 0.17 * height * zoom) };
}

/** The turn, from the start of a view, that brings the camera over a place. */
export function turnTo(aspect: number, goal: Goal, place: Point): Pick<Turned, "yaw" | "pitch"> {
  const { lat, lon } = latLonOf(startOf(aspect, goal).direction);
  return { yaw: place.lon * MathUtils.DEG2RAD - lon, pitch: MathUtils.clamp(place.lat * MathUtils.DEG2RAD, -STEEPEST, STEEPEST) - lat };
}

/**
 * The view for a goal: the whole belt, a city and its line to a satellite seen from the side, or the
 * satellite itself with the Earth behind it.
 */
export function exploreView(stage: Stage, aspect: number, goal: Goal, turned: Turned): View {
  const { satellite } = goal;
  if (goal.isClose && satellite?.heading) {
    return chaseView(stage, { ...satellite, heading: satellite.heading }, Math.max(1, 1 / aspect), turned);
  }
  const { focus, direction, distance, floor } = startOf(aspect, goal);
  const start = latLonOf(direction);
  if (isOverGround(goal)) {
    const lat = MathUtils.clamp(start.lat + turned.pitch, -STEEPEST, STEEPEST) * MathUtils.RAD2DEG;
    const lon = (start.lon + turned.yaw) * MathUtils.RAD2DEG;
    const below = onGlobe(lat, lon);
    const away = Math.max(CLOSEST, (distance - 1) * turned.zoom);
    const lean = LEANING * (1 - MathUtils.smoothstep(Math.log(away), Math.log(0.008), Math.log(0.25)));
    const north = onGlobe(lat + 90, lon);
    const eye = below.clone().addScaledVector(below, away * Math.cos(lean)).addScaledVector(north, -away * Math.sin(lean));
    return { focus: stage.fromGlobe(below), eye: stage.fromGlobe(eye), up: stage.north.clone(), fov: 38 };
  }

  const lat = MathUtils.clamp(start.lat + turned.pitch, -STEEPEST, STEEPEST) * MathUtils.RAD2DEG;
  const lon = (start.lon + turned.yaw) * MathUtils.RAD2DEG;
  const eye = onGlobe(lat, lon).multiplyScalar(distance * turned.zoom).add(focus);
  if (eye.length() < floor) eye.setLength(floor);
  return { focus: stage.fromGlobe(focus), eye: stage.fromGlobe(eye), up: stage.north.clone(), fov: 38 };
}

/** Where someone looks from the roof: degrees from true north, above the horizon, and from the top to the bottom of the picture. */
export type Look = { azimuth: number; elevation: number; fov: number };
/** Eyes of someone who stands on the roof of the home, in metres. */
const EYE = 7.85;
/** Where the way down starts, in metres. */
const HIGH = 1.1e7;
/** Degrees that the camera turns around itself on the way down, and those by which its lens opens in between. */
const SPIN = 75;
const RUSH = 20;

/**
 * The way from space onto the roof, `passed` seconds after its start: straight down over the city, and then the
 * camera tilts up to the sky without a stop.
 */
export function landingAt(passed: number, look: Look): { view: View; look: Look; height: number } {
  const share = MathUtils.clamp(passed / LANDING.seconds, 0, 1);
  // By factors, as all long ways: the ground comes closer at an even pace to the eye, and slows down over the roof.
  const fallen = mix(Math.min(1, share / 0.92), MathUtils.smoothstep(share, 0, 0.92), 0.6);
  const height = EYE + HIGH ** (1 - fallen) - fallen;
  const tilt = MathUtils.smoothstep(share, 0.52, 1);
  const now: Look = {
    // The camera turns as it falls, and looks the right way before it looks up.
    azimuth: look.azimuth - SPIN * (1 - MathUtils.smoothstep(share, 0, 0.62)),
    // Never exactly down, where no direction would be up in the picture.
    elevation: mix(-89.5, look.elevation, tilt),
    // The wider lens makes the fall feel faster.
    fov: mix(38, look.fov, tilt) + RUSH * Math.sin(Math.PI * Math.min(1, share / 0.7)) ** 2,
  };
  const eye = new Vector3(0, height * METRE, 0);
  const direction = toward(now.azimuth, now.elevation);
  const up = toward(now.azimuth, now.elevation + 90);
  const focus = eye.clone().addScaledVector(direction, Math.max(height, 60) * METRE);
  return { view: { eye, focus, up, fov: now.fov }, look: now, height: height / 1000 };
}

/** Where the camera is at a moment of the film. */
export function viewAt(stage: Stage, aspect: number, time: number): View {
  const shots = shotsOf(stage, aspect);
  const index = Math.max(
    0,
    shots.findLastIndex(([at]) => at <= time),
  );
  const [start, from] = shots[index]!;
  const [end, to] = shots[Math.min(index + 1, shots.length - 1)]!;
  const passed = end > start ? (time - start) / (end - start) : 1;
  const isTravel = start === TIMES.zoomOut || start === TIMES.dive;
  const amount = MathUtils.smoothstep(passed, 0, 1);

  // Distances run from metres to tens of thousands of kilometres, so they change by factors, not by steps.
  const distance = from.distance * (to.distance / from.distance) ** amount;
  const reached = (distance - from.distance) / (to.distance - from.distance || 1);
  const focus = from.focus.clone().lerp(to.focus, start === TIMES.zoomOut ? reached ** 1.4 : isTravel ? reached : amount);
  const direction = turnBetween(from.direction, to.direction, amount);
  // The wider lens in the middle of a fast move makes it feel faster.
  const rush = start === TIMES.zoomOut ? 16 * Math.sin(Math.PI * amount) : 0;

  // After the last shot the camera keeps breathing a little.
  if (time > TIMES.end) direction.applyAxisAngle(to.up, 0.09 * Math.sin((time - TIMES.end) * 0.22));

  return {
    focus,
    eye: focus.clone().addScaledVector(direction.normalize(), distance),
    up: from.up.clone().lerp(to.up, amount).normalize(),
    fov: mix(from.fov, to.fov, amount) + rush,
  };
}

/** Height over the ground in kilometres. Written so that it stays exact close to the ground. */
export function altitudeKm(eye: Vector3): number {
  const c = eye.lengthSq() + 2 * eye.y;
  return (c / (Math.sqrt(1 + c) + 1)) * EARTH_RADIUS_KM;
}
