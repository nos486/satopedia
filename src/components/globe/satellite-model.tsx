"use client";

import { lazy } from "react";
import { SceneFrame } from "../scene/scene-frame";

const Scene = lazy(() => import("./satellite-model-scene"));

/** One general model for every satellite, and labelled so: the real shapes are not in the data. */
export function SatelliteModel({ label, caption }: { label: string; caption: string }) {
  return (
    <figure>
      <SceneFrame label={label} fallback={<FlatSatellite />} className="h-64 bg-panel">
        <Scene />
      </SceneFrame>
      <figcaption className="mt-2 text-sm text-muted">{caption}</figcaption>
    </figure>
  );
}

function FlatSatellite() {
  return (
    <svg viewBox="-60 -20 120 40" aria-hidden className="w-64">
      {[-50, -36, -22, 10, 24, 38].map((x) => (
        <rect key={x} x={x} y={-9} width={12} height={18} className="fill-earth" />
      ))}
      <path d="M-50 0H50" className="stroke-muted" strokeWidth={1.5} />
      <rect x={-8} y={-10} width={16} height={20} className="fill-signal" />
      <path d="M-7 14a7 7 0 0 0 14 0z" className="fill-ink" />
    </svg>
  );
}
