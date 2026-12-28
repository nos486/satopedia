"use client";

import { useTranslations } from "next-intl";
import { lazy, useCallback, useEffect, useRef, useState } from "react";
import { formatAngle, formatPercent } from "@/lib/format";
import { simulatedSignal, type Pose } from "@/lib/signal";
import { SceneFrame } from "../scene/scene-frame";
import { useReducedMotion } from "../scene/use-reduced-motion";
import { Choice, Slider, styles } from "../ui";
import { DishDiagrams } from "./dish-diagrams";

const Scene = lazy(() => import("./dish-scene"));

const STEPS = ["azimuth", "elevation", "skew"] as const;
type Step = (typeof STEPS)[number];
const STEP_MS = 1800;
const ease = (x: number) => (x < 0.5 ? 2 * x * x : 1 - (2 - 2 * x) ** 2 / 2);
const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));

/** Where the dish stands before anyone turns it: low, unturned and well to the side of the target. */
const startFor = (target: Pose): Pose => ({
  azimuth: target.azimuth > 305 ? target.azimuth - 55 : target.azimuth + 55,
  elevation: 10,
  skew: 0,
});

export function DishTrainer({ target }: { target: Pose }) {
  const t = useTranslations("align");
  const reducedMotion = useReducedMotion();
  const [mode, setMode] = useState<"show" | "practice">("show");
  const [pose, setPose] = useState<Pose>(target);
  const [step, setStep] = useState<Step | null>(null);
  const frame = useRef(0);

  const stop = useCallback(() => {
    cancelAnimationFrame(frame.current);
    setStep(null);
  }, []);
  useEffect(() => () => cancelAnimationFrame(frame.current), []);

  function play() {
    stop();
    if (reducedMotion) return setPose(target);
    const from = startFor(target);
    const began = performance.now();
    const tick = (now: number) => {
      const elapsed = Math.max(0, now - began) / STEP_MS;
      const progress = (index: number) => ease(clamp(elapsed - index, 0, 1));
      const next = { ...from };
      STEPS.forEach((key, index) => (next[key] = from[key] + (target[key] - from[key]) * progress(index)));
      setPose(next);
      setStep(STEPS[Math.floor(elapsed)] ?? null);
      if (elapsed < STEPS.length) frame.current = requestAnimationFrame(tick);
    };
    frame.current = requestAnimationFrame(tick);
  }

  function changeMode(next: typeof mode) {
    stop();
    setMode(next);
    setPose(next === "show" ? target : startFor(target));
  }

  const turn = useCallback((azimuth: number, elevation: number) => {
    setPose((now) => ({
      ...now,
      azimuth: (now.azimuth + azimuth + 360) % 360,
      elevation: clamp(now.elevation + elevation, 0, 90),
    }));
  }, []);

  const signal = simulatedSignal(pose, target);
  const percent = Math.round(signal * 100);

  return (
    <section aria-labelledby="trainer-title">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <h2 id="trainer-title" className="text-2xl font-bold">
          {t("trainerTitle")}
        </h2>
        <Choice
          legend={t("mode")}
          hideLegend
          name="mode"
          value={mode}
          options={[
            { value: "show", label: t("modes.show") },
            { value: "practice", label: t("modes.practice") },
          ]}
          onChange={changeMode}
        />
      </div>

      <div className="mt-6 grid gap-8 lg:grid-cols-[1fr_20rem]">
        <SceneFrame
          label={t("sceneLabel")}
          fallback={<DishDiagrams pose={pose} target={target} />}
          className="-mx-4 h-96 overflow-hidden bg-panel sm:mx-0 lg:h-[30rem]"
        >
          <Scene
            pose={pose}
            target={mode === "show" ? target : null}
            signal={signal}
            winds={{ n: t("compass.n"), e: t("compass.e"), s: t("compass.s"), w: t("compass.w") }}
            onTurn={mode === "practice" ? turn : null}
          />
        </SceneFrame>

        {mode === "show" ? (
          <div>
            <ol className="space-y-6">
              {STEPS.map((key, index) => (
                <li
                  key={key}
                  aria-current={step === key ? "step" : undefined}
                  className="group grid grid-cols-[2.25rem_1fr] gap-x-4"
                >
                  <span
                    aria-hidden
                    className="grid size-9 place-items-center rounded-full border border-muted font-bold group-aria-[current=step]:border-signal group-aria-[current=step]:bg-signal group-aria-[current=step]:text-night"
                  >
                    {index + 1}
                  </span>
                  <div>
                    <p className="font-bold">{t(`show.${key}.title`)}</p>
                    <p className="mt-1 text-sm text-muted">{t(`show.${key}.text`)}</p>
                  </div>
                </li>
              ))}
            </ol>
            <button type="button" onClick={play} className={`mt-8 w-full sm:max-lg:w-auto ${styles.primary}`}>
              {t("play")}
            </button>
          </div>
        ) : (
          <div className="space-y-4">
            <div>
              <p className="flex justify-between gap-4">
                <span id="signal-label">{t("signal")}</span>
                <bdi dir="ltr" className="font-bold tabular-nums">{formatPercent(signal)}</bdi>
              </p>
              <div
                role="meter"
                aria-labelledby="signal-label"
                aria-valuemin={0}
                aria-valuemax={100}
                aria-valuenow={percent}
                className="mt-2 h-4 overflow-hidden rounded-sm bg-line"
              >
                <div className="h-full bg-signal" style={{ width: `${percent}%` }} />
              </div>
              <p className="mt-2 text-sm text-muted">{t("simulation")}</p>
            </div>
            <Slider
              label={t("numbers.azimuth")}
              shown={formatAngle(pose.azimuth)}
              min={0}
              max={359.5}
              step={0.5}
              value={pose.azimuth}
              onChange={(event) => setPose({ ...pose, azimuth: Number(event.target.value) })}
            />
            <Slider
              label={t("numbers.elevation")}
              shown={formatAngle(pose.elevation)}
              min={0}
              max={90}
              step={0.5}
              value={pose.elevation}
              onChange={(event) => setPose({ ...pose, elevation: Number(event.target.value) })}
            />
            <Slider
              label={t("numbers.skew")}
              shown={formatAngle(pose.skew)}
              min={-90}
              max={90}
              step={1}
              value={pose.skew}
              onChange={(event) => setPose({ ...pose, skew: Number(event.target.value) })}
            />
            <p role="status" className="min-h-14">
              {percent >= 95 ? t("found") : t("practiceHint")}
            </p>
          </div>
        )}
      </div>
    </section>
  );
}
