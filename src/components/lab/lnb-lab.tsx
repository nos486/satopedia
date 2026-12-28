"use client";

import { useTranslations } from "next-intl";
import { lazy, useState } from "react";
import { isolate, withUnit } from "@/lib/format";
import { CABLE_RANGE, lnbSetting, type Polarization } from "@/lib/lnb";
import { SceneFrame } from "../scene/scene-frame";
import { useReducedMotion } from "../scene/use-reduced-motion";
import { Choice, Ltr, Slider, styles } from "../ui";

const Scene = lazy(() => import("./lnb-scene"));
const RANGES = { Ku: [10700, 12750], C: [3400, 4200] } as const;
const mhz = (value: number) => withUnit(Number(value.toFixed(1)), "MHz");

/** Follows a signal through the LNB. The numbers come from the formulas, for whatever frequency is typed. */
export function LnbLab() {
  const t = useTranslations("lnb");
  const reducedMotion = useReducedMotion();
  const [band, setBand] = useState<keyof typeof RANGES>("Ku");
  const [text, setText] = useState("11000");
  const [polarization, setPolarization] = useState<Polarization>("V");

  const [min, max] = RANGES[band];
  const typed = Number(text.replace(",", "."));
  const setting = typed >= min && typed <= max ? lnbSetting(typed, polarization) : null;

  function changeBand(next: keyof typeof RANGES) {
    setBand(next);
    setText(next === "Ku" ? "11000" : "3800");
  }

  return (
    <div className="grid gap-8 lg:grid-cols-[1fr_20rem]">
      <SceneFrame
        label={t("sceneLabel")}
        fallback={null}
        className="-mx-4 h-80 overflow-hidden bg-panel sm:mx-0 lg:h-[26rem]"
      >
        <Scene
          vertical={polarization === "V" || polarization === "R"}
          highBand={setting?.tone ?? false}
          single={band === "C"}
          paused={reducedMotion || !setting}
          labels={{
            probes: t("parts.probes"),
            amplifier: t("parts.amplifier"),
            oscillator: setting ? mhz(setting.localOscillatorMHz) : t("parts.oscillator"),
            mixer: t("parts.mixer"),
            cable: setting ? mhz(setting.cableMHz) : t("parts.cable"),
          }}
        />
      </SceneFrame>

      <div className="space-y-6">
        <Choice
          legend={t("band")}
          name="band"
          value={band}
          options={[
            { value: "Ku", label: "Ku" },
            { value: "C", label: "C" },
          ]}
          onChange={changeBand}
        />
        <div>
          <label className="block">
            <span className={styles.label}>{t("frequency")}</span>
            <input
              inputMode="decimal"
              dir="ltr"
              value={text}
              onChange={(event) => setText(event.target.value)}
              aria-invalid={!setting}
              className={styles.field}
            />
          </label>
          <div className="mt-3">
            <Slider
              label={t("frequencySlider")}
              shown={setting ? mhz(typed) : "—"}
              min={min}
              max={max}
              step={1}
              value={setting ? typed : min}
              onChange={(event) => setText(event.target.value)}
            />
          </div>
        </div>
        <Choice
          legend={t("polarization")}
          name="lnb-polarization"
          value={polarization}
          options={(["V", "H", "R", "L"] as const).map((value) => ({ value, label: value }))}
          onChange={setPolarization}
        />
      </div>

      <div className="lg:col-span-2">
        {setting ? (
          <dl aria-live="polite" className="grid gap-x-8 sm:grid-cols-2 lg:grid-cols-4">
            {(
              [
                ["volts", `${setting.volts} V`],
                ["tone", band === "C" ? t("toneUnused") : setting.tone ? t("toneOn") : t("toneOff")],
                ["oscillator", mhz(setting.localOscillatorMHz)],
                ["cable", mhz(setting.cableMHz)],
              ] as const
            ).map(([key, value]) => (
              <div key={key} className="flex justify-between gap-4 border-t border-line py-3 lg:block">
                <dt className="text-muted">{t(`result.${key}`)}</dt>
                <dd className={`text-lg font-bold ${key === "cable" ? "text-signal" : ""}`}>
                  {key === "tone" ? value : <Ltr>{value}</Ltr>}
                </dd>
              </div>
            ))}
          </dl>
        ) : (
          <p role="status" className="text-alert">
            {t("outside", { range: isolate(`${min}–${max} MHz`) })}
          </p>
        )}
        <p className="mt-3 max-w-prose text-sm text-muted">
          {t(band === "Ku" ? "formulaKu" : "formulaC", { range: isolate(`${CABLE_RANGE[0]}–${CABLE_RANGE[1]} MHz`) })}
        </p>
      </div>
    </div>
  );
}
