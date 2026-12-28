"use client";

import { useTranslations } from "next-intl";
import { lazy, useState } from "react";
import { formatAngle, formatPercent } from "@/lib/format";
import { oppositeShare, wantedShare } from "@/lib/signal";
import { SceneFrame } from "../scene/scene-frame";
import { useReducedMotion } from "../scene/use-reduced-motion";
import { Choice, Slider, styles } from "../ui";

const Scene = lazy(() => import("./wave-scene"));

export type Wave = "V" | "H" | "R" | "L";
const isLinear = (wave: Wave) => wave === "V" || wave === "H";

export function PolarizationLab() {
  const t = useTranslations("lab");
  const reducedMotion = useReducedMotion();
  const [wave, setWave] = useState<Wave>("V");
  const [probe, setProbe] = useState<"linear" | "circular">("linear");
  const [error, setError] = useState(0);
  const [paused, setPaused] = useState<boolean | null>(null);
  const isPaused = paused ?? reducedMotion;

  // A probe of the other kind takes half of every wave, whichever way it is turned.
  const matches = isLinear(wave) === (probe === "linear");
  const wanted = !matches ? 0.5 : probe === "linear" ? wantedShare(error) : 1;
  const opposite = !matches ? 0.5 : probe === "linear" ? oppositeShare(error) : 0;
  const probeAngle = (wave === "H" ? 90 : 0) + error;

  const verdict = !matches
    ? probe === "linear"
      ? "circularIntoLinear"
      : "linearIntoCircular"
    : probe === "circular"
      ? "circular"
      : Math.abs(error) <= 5
        ? "aligned"
        : Math.abs(error) >= 80
          ? "crossed"
          : "turned";

  return (
    <div className="grid gap-8 lg:grid-cols-[1fr_20rem]">
      <div>
        <SceneFrame
          label={t("sceneLabel")}
          fallback={<FlatProbe wave={wave} probeAngle={probeAngle} />}
          className="-mx-4 h-80 overflow-hidden bg-panel sm:mx-0 lg:h-[28rem]"
        >
          <Scene wave={wave} probeAngle={probeAngle} probe={probe} paused={isPaused} />
        </SceneFrame>
        <div className="mt-3 flex flex-wrap items-center justify-between gap-4 text-sm text-muted">
          <ul className="flex flex-wrap gap-x-6 gap-y-1">
            <li className="flex items-center gap-2">
              <span aria-hidden className="h-0.5 w-8 bg-signal" />
              {t(`waves.${wave}`)}
            </li>
            <li className="flex items-center gap-2">
              <span aria-hidden className="w-8 border-t-2 border-dashed border-[#58b4d8]" />
              {t("oppositeWave")}
            </li>
          </ul>
          <button type="button" onClick={() => setPaused(!isPaused)} className={`cursor-pointer py-2 ${styles.link}`}>
            {isPaused ? t("resume") : t("pause")}
          </button>
        </div>
      </div>

      <div className="space-y-6">
        <Choice
          legend={t("wave")}
          name="wave"
          value={wave}
          options={(["V", "H", "R", "L"] as const).map((value) => ({ value, label: t(`waveShort.${value}`) }))}
          onChange={setWave}
        />
        <Choice
          legend={t("probe")}
          name="probe"
          value={probe}
          options={[
            { value: "linear", label: t("probes.linear") },
            { value: "circular", label: t("probes.circular") },
          ]}
          onChange={setProbe}
        />
        <Slider
          label={t("error")}
          shown={formatAngle(error, 0)}
          min={-90}
          max={90}
          step={1}
          value={error}
          onChange={(event) => setError(Number(event.target.value))}
        />
        <Share label={t("wanted")} share={wanted} className="bg-signal" />
        <Share
          label={t("opposite")}
          share={opposite}
          className="bg-[repeating-linear-gradient(90deg,#58b4d8_0_6px,transparent_6px_9px)]"
        />
        <p role="status" className="min-h-20 text-muted">
          {t(`verdicts.${verdict}`)}
        </p>
      </div>
    </div>
  );
}

function Share({ label, share, className }: { label: string; share: number; className: string }) {
  const percent = Math.round(share * 100);
  return (
    <div>
      <p className="flex justify-between gap-4">
        <span>{label}</span>
        <bdi dir="ltr" className="font-bold tabular-nums">{formatPercent(share)}</bdi>
      </p>
      <div
        role="meter"
        aria-label={label}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={percent}
        className="mt-2 h-4 overflow-hidden rounded-sm bg-line"
      >
        <div className={`h-full ${className}`} style={{ width: `${percent}%` }} />
      </div>
    </div>
  );
}

/** The wave and the probe as the LNB sees them, head on. */
function FlatProbe({ wave, probeAngle }: { wave: Wave; probeAngle: number }) {
  return (
    <svg viewBox="-50 -50 100 100" aria-hidden className="min-h-0 w-full max-w-64 flex-1">
      <circle r={45} fill="none" className="stroke-line" strokeWidth={2} />
      {isLinear(wave) ? (
        <path d="M0-38V38" transform={wave === "H" ? "rotate(90)" : undefined} className="stroke-signal" strokeWidth={3} />
      ) : (
        <circle r={32} fill="none" className="stroke-signal" strokeWidth={3} />
      )}
      <path d="M0-24V24" transform={`rotate(${probeAngle})`} className="stroke-ink" strokeWidth={5} strokeLinecap="round" />
    </svg>
  );
}
