"use client";

import { useTranslations } from "next-intl";
import { useState, type ReactNode } from "react";
import { BitRateBars } from "@/components/lab/bit-rate-bars";
import { Choice, Ltr, Slider, styles } from "@/components/ui";
import { withUnit } from "@/lib/format";
import { bitRateMbps, diseqcCommand, MODES, type Mode } from "@/lib/lnb";
import { ORBIT_RADIUS } from "@/lib/look";
import { orbitPeriodHours, SIDEREAL_DAY_HOURS } from "@/lib/orbit";

/** The frame that sets the part to play with apart from the text. */
export function Activity({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="my-10 border-y-2 border-signal py-6" aria-label={title}>
      <p className="mb-5 text-lg font-bold">{title}</p>
      {children}
    </section>
  );
}

/** Altitude against the length of one turn: at one height only, a satellite keeps pace with the Earth. */
export function OrbitActivity() {
  const t = useTranslations("activities.orbit");
  const [altitude, setAltitude] = useState(20000);
  const hours = orbitPeriodHours(altitude);
  const difference = hours - SIDEREAL_DAY_HOURS;
  const isStationary = Math.abs(difference) < 0.06;
  const radius = 1 + altitude / 6378.137;

  return (
    <Activity title={t("title")}>
      <div className="grid items-center gap-8 sm:grid-cols-2">
        <svg viewBox="-9 -9 18 18" role="img" aria-label={t("alt")} className="w-full max-w-sm">
          <circle r={ORBIT_RADIUS} fill="none" className="stroke-muted" strokeWidth={0.05} strokeDasharray="0.2 0.2" />
          <circle r={radius} fill="none" className={isStationary ? "stroke-signal" : "stroke-earth"} strokeWidth={0.08} />
          <circle r={1} className="fill-earth" />
          <circle cx={radius} r={0.28} className="fill-signal" />
        </svg>
        <div className="space-y-5">
          <Slider
            label={t("altitude")}
            shown={`${altitude} km`}
            min={400}
            max={50000}
            step={1}
            value={altitude}
            onChange={(event) => {
              // The slider catches on the one altitude that the lesson is about.
              const next = Number(event.target.value);
              setAltitude(Math.abs(next - 35786) < 250 ? 35786 : next);
            }}
          />
          <p>
            {t("period")} <Ltr className="text-xl font-bold">{withUnit(hours.toFixed(1), "h")}</Ltr>
          </p>
          <p role="status" className={`min-h-14 ${isStationary ? "text-signal" : "text-muted"}`}>
            {isStationary ? t("stationary") : difference < 0 ? t("faster") : t("slower")}
          </p>
          <button type="button" onClick={() => setAltitude(35786)} className={styles.secondary}>
            {t("snap")}
          </button>
        </div>
      </div>
    </Activity>
  );
}

const BANDS = [
  { band: "C", from: 3.4, to: 4.2 },
  { band: "Ku", from: 10.7, to: 12.75 },
  { band: "Ka", from: 17.3, to: 21.2 },
] as const;

/** Wavelength and gain for a dish size, from the frequency alone. */
export function BandActivity() {
  const t = useTranslations("activities.bands");
  const [band, setBand] = useState<"C" | "Ku" | "Ka">("Ku");
  const [size, setSize] = useState(80);
  const { from, to } = BANDS.find((b) => b.band === band)!;
  const wavelengthCm = 29.9792458 / ((from + to) / 2);
  // The usual approximation for a round dish.
  const beam = (70 * wavelengthCm) / size;
  const scale = (ghz: number) => (ghz / 22) * 100;

  return (
    <Activity title={t("title")}>
      <svg viewBox="0 0 100 13" aria-hidden className="w-full" direction="ltr">
        <path d="M0 8H100" className="stroke-muted" strokeWidth={0.2} />
        {[0, 5, 10, 15, 20].map((ghz) => (
          <text key={ghz} x={scale(ghz) + 0.4} y={12} className="fill-muted text-[2.4px]">{withUnit(ghz, "GHz")}</text>
        ))}
        {BANDS.map((b) => (
          <g key={b.band}>
            <rect x={scale(b.from)} width={scale(b.to - b.from)} y={3.5} height={4.5} className={b.band === band ? "fill-signal" : "fill-earth"} />
            <text x={scale((b.from + b.to) / 2)} y={2.6} textAnchor="middle" className="fill-ink text-[2.6px] font-bold">
              {b.band}
            </text>
          </g>
        ))}
      </svg>
      <div className="mt-6 grid gap-6 sm:grid-cols-2">
        <Choice
          legend={t("band")}
          name="lesson-band"
          value={band}
          options={BANDS.map((b) => ({ value: b.band, label: b.band }))}
          onChange={setBand}
        />
        <Slider
          label={t("dish")}
          shown={`${size} cm`}
          min={40}
          max={300}
          step={5}
          value={size}
          onChange={(event) => setSize(Number(event.target.value))}
        />
      </div>
      <dl className="mt-6 grid gap-4 sm:grid-cols-3">
        {[
          [t("range"), `${from}–${to} GHz`],
          [t("wavelength"), `${wavelengthCm.toFixed(1)} cm`],
          [t("beam"), `${beam.toFixed(1)}°`],
        ].map(([label, value]) => (
          <div key={label}>
            <dt className="text-sm text-muted">{label}</dt>
            <dd className="text-xl font-bold">
              <Ltr>{value}</Ltr>
            </dd>
          </div>
        ))}
      </dl>
      <p className="mt-4 text-sm text-muted">{t("note")}</p>
    </Activity>
  );
}

export function BitRateActivity() {
  const t = useTranslations("activities.transponder");
  const [symbolRate, setSymbolRate] = useState(27500);
  const [mode, setMode] = useState<Mode>("DVB-S QPSK 3/4");
  const modes = Object.keys(MODES) as Mode[];

  return (
    <Activity title={t("title")}>
      <div className="grid gap-6 sm:grid-cols-2">
        <Slider
          label={t("symbolRate")}
          shown={`${symbolRate} kS/s`}
          min={2000}
          max={45000}
          step={100}
          value={symbolRate}
          onChange={(event) => setSymbolRate(Number(event.target.value))}
        />
        <label className="block">
          <span className={styles.label}>{t("mode")}</span>
          <select dir="ltr" value={mode} onChange={(event) => setMode(event.target.value as Mode)} className={styles.field}>
            {modes.map((name) => (
              <option key={name}>{name}</option>
            ))}
          </select>
        </label>
      </div>
      <p className="mt-6" role="status">
        {t("bitRate")} <Ltr className="text-2xl font-bold">{withUnit(bitRateMbps(symbolRate, mode).toFixed(1), "Mbit/s")}</Ltr>
      </p>
      <BitRateBars label={t("chart")} symbolRate={symbolRate} chosen={mode} />
    </Activity>
  );
}

export function DiseqcActivity() {
  const t = useTranslations("activities.diseqc");
  const [port, setPort] = useState<"0" | "1" | "2" | "3">("0");
  const [polarization, setPolarization] = useState<"V" | "H">("V");
  const [band, setBand] = useState<"low" | "high">("low");
  const index = Number(port) as 0 | 1 | 2 | 3;
  const names = ["A", "B", "C", "D"] as const;

  return (
    <Activity title={t("title")}>
      <div className="grid gap-8 sm:grid-cols-2">
        <svg viewBox="0 0 100 80" role="img" aria-label={t("alt", { port: names[index] })} className="w-full max-w-sm">
          {names.map((name, i) => {
            const isOn = i === index;
            const x = 14 + i * 24;
            return (
              <g key={name}>
                <path d={`M${x} 18V32`} className={isOn ? "stroke-signal" : "stroke-muted"} strokeWidth={isOn ? 2 : 1} />
                <path d={`M${x - 8} 6Q${x} 22 ${x + 8} 6`} fill="none" className={isOn ? "stroke-signal" : "stroke-muted"} strokeWidth={2} />
                <text x={x + 4} y={29} className="fill-ink text-[6px] font-bold">
                  {name}
                </text>
              </g>
            );
          })}
          <rect x={4} y={32} width={92} height={20} className="fill-line" />
          <path d={`M${14 + index * 24} 32L50 52V74`} fill="none" className="stroke-signal" strokeWidth={2} />
          <circle cx={50} cy={74} r={3} className="fill-signal" />
        </svg>
        <div className="space-y-5">
          <Choice
            legend={t("port")}
            name="port"
            value={port}
            options={names.map((name, i) => ({ value: String(i) as typeof port, label: name }))}
            onChange={setPort}
          />
          <Choice
            legend={t("polarization")}
            name="diseqc-polarization"
            value={polarization}
            options={[
              { value: "V", label: "V" },
              { value: "H", label: "H" },
            ]}
            onChange={setPolarization}
          />
          <Choice
            legend={t("band")}
            name="diseqc-band"
            value={band}
            options={[
              { value: "low", label: t("low") },
              { value: "high", label: t("high") },
            ]}
            onChange={setBand}
          />
          <p role="status">
            {t("command")}{" "}
            <Ltr className="text-2xl font-bold">{diseqcCommand(index, polarization === "H", band === "high")}</Ltr>
          </p>
        </div>
      </div>
    </Activity>
  );
}
