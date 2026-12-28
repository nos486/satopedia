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
}: {
  groups: { position: number; isUp: boolean }[];
  place: { lat: number; lon: number } | null;
  selected: number | null;
}) {
  const from = place && at(place.lon, Math.cos(place.lat * rad));
  const to = selected === null ? null : at(selected, ORBIT_RADIUS);
  return (
    <svg viewBox="-7.4 -7.4 14.8 14.8" aria-hidden className="min-h-0 w-full max-w-md flex-1">
      <circle r={ORBIT_RADIUS} fill="none" className="stroke-line" strokeWidth={0.05} />
      <circle r={1} className="fill-earth" />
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
