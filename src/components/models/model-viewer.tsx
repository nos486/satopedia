"use client";

import { useTranslations } from "next-intl";
import { lazy, useState } from "react";
import { SceneFrame } from "../scene/scene-frame";
import type { Shown } from "./model-scene";

const Scene = lazy(() => import("./model-scene"));

const NEAREST = 4;

/** One model that turns by itself and can be turned by hand, with buttons to come closer. */
export function ModelViewer({ shown, label, className }: { shown: Shown; label: string; className: string }) {
  const t = useTranslations("models");
  const [zoom, setZoom] = useState(1);
  const [isNight, setIsNight] = useState(false);
  const isLandmark = shown.kind === "landmark";
  const button =
    "grid size-11 cursor-pointer place-items-center rounded-sm border border-muted bg-night/85 text-xl hover:border-ink disabled:cursor-default disabled:opacity-50";

  return (
    <div className="relative">
      <SceneFrame label={label} fallback={isLandmark ? <FlatTower /> : <FlatSatellite />} className={className}>
        <Scene shown={shown} zoom={zoom} isNight={isNight} />
      </SceneFrame>
      <div className="absolute end-2 bottom-2 flex gap-2">
        {isLandmark && (
          <button type="button" aria-pressed={isNight} onClick={() => setIsNight(!isNight)} className={`${button} aria-pressed:border-signal aria-pressed:text-signal`} aria-label={t("night")}>
            <svg viewBox="0 0 20 20" aria-hidden className="size-5 fill-current">
              <path d="M8 2a8 8 0 1 0 10 10A7 7 0 0 1 8 2z" />
            </svg>
          </button>
        )}
        <button type="button" disabled={zoom >= NEAREST} onClick={() => setZoom(zoom * 1.4)} className={button} aria-label={t("closer")}>
          <svg viewBox="0 0 20 20" aria-hidden className="size-5 stroke-current stroke-2">
            <path d="M10 3v14M3 10h14" />
          </svg>
        </button>
        <button type="button" disabled={zoom <= 1} onClick={() => setZoom(Math.max(1, zoom / 1.4))} className={button} aria-label={t("farther")}>
          <svg viewBox="0 0 20 20" aria-hidden className="size-5 stroke-current stroke-2">
            <path d="M3 10h14" />
          </svg>
        </button>
      </div>
    </div>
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

function FlatTower() {
  return (
    <svg viewBox="-30 -80 60 82" aria-hidden className="h-40">
      <path d="M-5 0-2.5-52h5L5 0z" className="fill-muted" />
      <path d="M-3-50-10-60l3-6H7l3 6L3-50z" className="fill-earth" />
      <path d="M0-66v-14" className="stroke-signal" strokeWidth={1.5} />
      <path d="M-30 0H30" className="stroke-line" strokeWidth={2} />
    </svg>
  );
}
