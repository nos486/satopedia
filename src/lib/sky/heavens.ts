import {
  Body,
  GeoVector,
  Illumination,
  Observer,
  ObserverVector,
  RotateVector,
  Rotation_EQJ_HOR,
  Vector,
  type AstroTime,
  MakeTime,
} from "astronomy-engine";
import { minus, unit, type Vec } from "./directions";

export type Point = { lat: number; lon: number };

export const PLANETS = ["mercury", "venus", "mars", "jupiter", "saturn"] as const;
export type Planet = (typeof PLANETS)[number];

const BODIES: Record<Planet, Body> = {
  mercury: Body.Mercury,
  venus: Body.Venus,
  mars: Body.Mars,
  jupiter: Body.Jupiter,
  saturn: Body.Saturn,
};
const KM_PER_AU = 149_597_870.7;

/** The visitor's sky at one moment: turns directions among the stars into directions over their city. */
export type Frame = {
  time: AstroTime;
  /** Rows of the turn from J2000 (x to the equinox, z to the north pole) to the sky's x, y, z. */
  turn: readonly [Vec, Vec, Vec];
  /** The visitor from the centre of the Earth in km, J2000. */
  observer: Vec;
};

export function frameAt(place: Point, at: Date): Frame {
  const time = MakeTime(at);
  const observer = new Observer(place.lat, place.lon, 0);
  const rotation = Rotation_EQJ_HOR(time, observer);
  const turned = ([0, 1, 2] as const).map((axis) => {
    const e = RotateVector(rotation, new Vector(axis === 0 ? 1 : 0, axis === 1 ? 1 : 0, axis === 2 ? 1 : 0, time));
    return [-e.y, e.z, -e.x] as const; // the library's axes are north, west and up
  });
  const [a, b, c] = turned as [Vec, Vec, Vec];
  const from = ObserverVector(time, observer, false);
  return {
    time,
    turn: [
      [a[0], b[0], c[0]],
      [a[1], b[1], c[1]],
      [a[2], b[2], c[2]],
    ],
    observer: [from.x * KM_PER_AU, from.y * KM_PER_AU, from.z * KM_PER_AU],
  };
}

export const turnToSky = ({ turn: [x, y, z] }: Frame, v: Vec): Vec => [
  x[0] * v[0] + x[1] * v[1] + x[2] * v[2],
  y[0] * v[0] + y[1] * v[1] + y[2] * v[2],
  z[0] * v[0] + z[1] * v[1] + z[2] * v[2],
];

/** The direction of a body as the visitor sees it, which matters for the Moon: it is near enough to shift. */
function directionOf(frame: Frame, body: Body): Vec {
  const { x, y, z } = GeoVector(body, frame.time, true);
  return unit(turnToSky(frame, minus([x * KM_PER_AU, y * KM_PER_AU, z * KM_PER_AU], frame.observer)));
}

export type Heavens = {
  sun: Vec;
  moon: { direction: Vec; /** Share of the disc that is lit, from 0 to 1. */ lit: number };
  planets: { name: Planet; direction: Vec; magnitude: number }[];
};

export function heavensAt(frame: Frame): Heavens {
  return {
    sun: directionOf(frame, Body.Sun),
    moon: { direction: directionOf(frame, Body.Moon), lit: Illumination(Body.Moon, frame.time).phase_fraction },
    planets: PLANETS.map((name) => ({
      name,
      direction: directionOf(frame, BODIES[name]),
      magnitude: Illumination(BODIES[name], frame.time).mag,
    })),
  };
}

export const sunDirection = (frame: Frame) => directionOf(frame, Body.Sun);

/** Right ascension and declination in degrees as a J2000 unit vector. */
export function starVector(ra: number, dec: number): Vec {
  const [a, d] = [(ra * Math.PI) / 180, (dec * Math.PI) / 180];
  return [Math.cos(a) * Math.cos(d), Math.sin(a) * Math.cos(d), Math.sin(d)];
}
