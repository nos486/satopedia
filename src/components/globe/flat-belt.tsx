import type { Ring } from "../film/rings";
import { LAYER_COLORS } from "../layer-colors";
import { ORBIT_RADIUS } from "@/lib/look";

const rad = Math.PI / 180;
/** Seen from above the North Pole: 0° points right and east runs counterclockwise. */
const at = (longitude: number, radius: number) =>
  [radius * Math.cos(longitude * rad), -radius * Math.sin(longitude * rad)] as const;

/** The belt from above, for browsers that cannot draw the globe. */
export function FlatBelt({
  groups,
  place,
  selected,
  rings = [],
}: {
  groups: { position: number; isUp: boolean }[];
  place: { lat: number; lon: number } | null;
  selected: number | null;
  /** Orbits of the other layers, drawn as circles at their mean height. */
  rings?: readonly Ring[];
}) {
  const from = place && at(place.lon, Math.cos(place.lat * rad));
  const to = selected === null ? null : at(selected, ORBIT_RADIUS);
  return (
    <svg viewBox="-7.4 -7.4 14.8 14.8" aria-hidden className="min-h-0 w-full max-w-md flex-1">
      <circle r={ORBIT_RADIUS} fill="none" className="stroke-line" strokeWidth={0.05} />
      <circle r={1} className="fill-earth" />
      {[...new Map(rings.map((ring) => [`${ring.layer} ${((ring.perigee + ring.apogee) / 2).toFixed(1)}`, ring])).entries()].map(([key, ring]) => (
        <circle key={key} r={(ring.perigee + ring.apogee) / 2} fill="none" stroke={LAYER_COLORS[ring.layer]} strokeWidth={0.02} opacity={ring.isFaint ? 0.3 : 0.8} />
      ))}
      {from && to && <path d={`M${from}L${to}`} className="stroke-signal" strokeWidth={0.06} />}
      {groups.map(({ position, isUp }) => {
        const [cx, cy] = at(position, ORBIT_RADIUS);
        return (
          <circle
            key={position}
            cx={cx}
            cy={cy}
            r={position === selected ? 0.28 : 0.12}
            className={isUp ? "fill-signal" : "fill-muted"}
          />
        );
      })}
      {from && <circle cx={from[0]} cy={from[1]} r={0.14} className="fill-signal" />}
    </svg>
  );
}
