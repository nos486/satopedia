"use client";

import type { MouseEvent } from "react";
import { formatPosition } from "@/lib/format";
import { wrapLongitude } from "@/lib/satellites";

const WIDTH = 1080; // 3 units per degree
const x = (degrees: number) => (degrees + 180) * (WIDTH / 360);
const MARKS = [-150, -120, -90, -60, -30, 0, 30, 60, 90, 120, 150];

/**
 * The whole belt unrolled from 180°W to 180°E, one tick for each occupied position. It is a shortcut for
 * the pointer; the position list next to it does the same from the keyboard.
 */
export function OrbitStrip({
  label,
  positions,
  highlighted,
  onChoose,
}: {
  label: string;
  positions: number[];
  highlighted: Set<number>;
  onChoose: (position: number) => void;
}) {
  function choose(event: MouseEvent<SVGSVGElement>) {
    const box = event.currentTarget.getBoundingClientRect();
    const longitude = ((event.clientX - box.left) / box.width) * 360 - 180;
    const distance = (position: number) => Math.abs(wrapLongitude(position) - longitude);
    const nearest = positions.reduce((best, p) => (distance(p) < distance(best) ? p : best), positions[0]!);
    if (distance(nearest) < 6) onChoose(nearest);
  }

  return (
    <div dir="ltr">
      <svg
        viewBox={`0 0 ${WIDTH} 44`}
        preserveAspectRatio="none"
        role="img"
        aria-label={label}
        onClick={choose}
        className="block h-16 w-full cursor-pointer"
      >
        <line x1={0} x2={WIDTH} y1={43.5} y2={43.5} className="stroke-muted" strokeWidth={1} vectorEffect="non-scaling-stroke" />
        {positions.map((position) => {
          const isOn = highlighted.has(position);
          return (
            <line
              key={position}
              x1={x(wrapLongitude(position))}
              x2={x(wrapLongitude(position))}
              y1={isOn ? 4 : 30}
              y2={43}
              className={isOn ? "stroke-signal" : "stroke-line"}
              strokeWidth={2}
              vectorEffect="non-scaling-stroke"
            />
          );
        })}
      </svg>
      <div aria-hidden className="relative h-6 text-xs text-muted">
        {MARKS.map((mark) => (
          <span
            key={mark}
            className={`absolute top-1 -translate-x-1/2 tabular-nums ${mark % 60 === 0 ? "" : "max-sm:hidden"}`}
            style={{ left: `${(x(mark) / WIDTH) * 100}%` }}
          >
            {formatPosition(mark)}
          </span>
        ))}
      </div>
    </div>
  );
}
