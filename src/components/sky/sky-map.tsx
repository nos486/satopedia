"use client";

import { useTranslations } from "next-intl";
import { look } from "@/lib/look";
import { azimuthOf, elevationOf, toward, type Vec } from "@/lib/sky/directions";
import { frameAt, heavensAt, starVector, turnToSky, type Point } from "@/lib/sky/heavens";
import { famousName, NAMED_STARS } from "@/lib/sky/names";
import { sight, type Track } from "@/lib/sky/passers";
import type { Layer } from "./view";

const SIZE = 100;

/** Looking up from the back: the middle is overhead, north is at the top, and east is therefore on the left. */
function flat(direction: Vec): [number, number] {
  const away = ((90 - elevationOf(direction)) / 90) * SIZE;
  const azimuth = (azimuthOf(direction) * Math.PI) / 180;
  return [-Math.sin(azimuth) * away, -Math.cos(azimuth) * away];
}

/** The sky as a round map, for browsers without 3D. */
export function SkyMap({
  place,
  at,
  tracks,
  positions,
  layers,
  drawn,
}: {
  place: Point;
  at: number;
  tracks: readonly Track[];
  positions: readonly { position: number }[];
  layers: Record<Layer, boolean>;
  drawn: boolean;
}) {
  const t = useTranslations("sky");
  const tLook = useTranslations("look.winds");
  const frame = frameAt(place, new Date(at));
  const { sun, moon, planets } = heavensAt(frame);
  const isDark = elevationOf(sun) < -6;

  const bodies = [
    ...planets.map(({ name, direction }) => ({ key: name as string, direction, text: t(`planets.${name}`) })),
    { key: "moon", direction: moon.direction, text: t("planets.moon") },
  ].filter(({ direction }) => direction[1] > 0);
  const passing = tracks.flatMap((track) => {
    const position = track.seenAt(frame, place);
    if (!position || position[1] <= 0) return [];
    const { isLit } = sight(track, position, sun);
    if (!drawn && !(isLit && isDark && track.isBright)) return [];
    const famous = famousName(track.id);
    return [{ id: track.id, at: flat(position), isLit, text: famous ? t(`famous.${famous}`) : null }];
  });
  const winds = [["n", 0], ["e", 90], ["s", 180], ["w", 270]] as const;

  return (
    <svg viewBox="-125 -118 250 236" role="img" aria-label={t("mapLabel")} className="min-h-0 w-full max-w-2xl grow">
      <circle r={SIZE} className="fill-panel stroke-muted" strokeWidth="0.6" />
      {[30, 60].map((height) => (
        <circle key={height} r={((90 - height) / 90) * SIZE} className="fill-none stroke-line" strokeWidth="0.4" />
      ))}
      {winds.map(([wind, azimuth]) => {
        const [x, y] = flat(toward(azimuth, 0));
        return (
          <text key={wind} x={x * 1.1} y={y * 1.1 + 2} textAnchor="middle" className="fill-ink text-[6px] font-bold">
            {tLook(wind)}
          </text>
        );
      })}
      {(isDark || drawn) && layers.stars &&
        Object.entries(NAMED_STARS).map(([name, [ra, dec]]) => {
          const direction = turnToSky(frame, starVector(ra, dec));
          if (direction[1] <= 0) return null;
          const [x, y] = flat(direction);
          return <circle key={name} cx={x} cy={y} r="0.9" className="fill-muted" />;
        })}
      {drawn && layers.belt &&
        positions.map(({ position }) => {
          const { azimuth, elevation } = look(place.lat, place.lon, position);
          if (elevation <= 0) return null;
          const [x, y] = flat(toward(azimuth, elevation));
          return <circle key={position} cx={x} cy={y} r="1.1" className="fill-signal" />;
        })}
      {(layers.passers || !drawn) &&
        passing.map(({ id, at: [x, y], isLit, text }) => (
          <g key={id}>
            <circle cx={x} cy={y} r={text ? 2.2 : 1.2} className={isLit ? "fill-ink" : "fill-earth"} />
            {text && (
              <text x={x} y={y - 4} textAnchor="middle" className="fill-ink text-[5.5px]">
                {text}
              </text>
            )}
          </g>
        ))}
      {bodies.map(({ key, direction, text }) => {
        const [x, y] = flat(direction);
        return (
          <g key={key}>
            <circle cx={x} cy={y} r={key === "moon" ? 3 : 1.6} className="fill-[#ffe6c4]" />
            <text x={x} y={y + 8} textAnchor="middle" className="fill-muted text-[5.5px]">
              {text}
            </text>
          </g>
        );
      })}
    </svg>
  );
}
