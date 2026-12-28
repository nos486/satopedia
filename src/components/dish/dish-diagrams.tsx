"use client";

import { useTranslations } from "next-intl";
import type { ReactNode } from "react";
import { formatAngle } from "@/lib/format";
import type { Pose } from "@/lib/signal";
import { Ltr } from "../ui";

const line = { fill: "none", strokeWidth: 1.5, strokeLinecap: "round" } as const;

type Props = {
  angle: number;
  /** Drawn as a dashed line. */
  target: number;
};

function Drawing({ children }: { children: ReactNode }) {
  return (
    <svg viewBox="-50 -50 100 100" aria-hidden className="w-full">
      {children}
    </svg>
  );
}

/** From above, on a compass. */
function Azimuth({ angle, target }: Props) {
  const t = useTranslations("align");
  return (
    <Drawing>
      <circle r={38} className="stroke-muted" {...line} />
      {(["n", "e", "s", "w"] as const).map((wind, i) => (
        <text key={wind} transform={`rotate(${i * 90}) translate(0 -43) rotate(${-i * 90})`} className="fill-ink text-[7px]" textAnchor="middle" dominantBaseline="middle">
          {t(`compass.${wind}`)}
        </text>
      ))}
      {Array.from({ length: 36 }, (_, i) => (
        <path key={i} d={i % 9 === 0 ? "M0-38v6" : "M0-38v3"} transform={`rotate(${i * 10})`} className="stroke-muted" strokeWidth={0.7} />
      ))}
      <path d="M0 0V-36" strokeDasharray="3 3" transform={`rotate(${target})`} className="stroke-ink" {...line} />
      <g transform={`rotate(${angle})`}>
        <path d="M0 0V-30" className="stroke-signal" {...line} strokeWidth={2.5} />
        <path d="M-11-3Q0 5 11-3" className="stroke-signal" {...line} strokeWidth={3} />
      </g>
    </Drawing>
  );
}

/** From the side, over the horizon. */
function Elevation({ angle, target }: Props) {
  return (
    <Drawing>
      <path d="M-44 30H44" className="stroke-muted" {...line} />
      <path d="M-25 30V10" className="stroke-muted" {...line} strokeWidth={3} />
      <g transform="translate(-25 10)">
        <path d="M0 0H64" strokeDasharray="1 3" className="stroke-muted" {...line} />
        <path d="M0 0H64" strokeDasharray="3 3" transform={`rotate(${-target})`} className="stroke-ink" {...line} />
        <g transform={`rotate(${-angle})`}>
          <path d="M0 0H56" className="stroke-signal" {...line} strokeWidth={2.5} />
          <path d="M4-13Q-4 0 4 13" className="stroke-signal" {...line} strokeWidth={3} />
        </g>
      </g>
    </Drawing>
  );
}

/** The LNB from behind the dish. */
function Skew({ angle, target }: Props) {
  return (
    <Drawing>
      <circle r={34} className="stroke-muted" {...line} />
      <path d="M0-42V42" strokeDasharray="1 3" className="stroke-muted" {...line} />
      <path d="M0-34V34" strokeDasharray="3 3" transform={`rotate(${target})`} className="stroke-ink" {...line} />
      <g transform={`rotate(${angle})`}>
        <circle r={13} className="fill-panel stroke-signal" strokeWidth={2.5} />
        <path d="M0-28V-13M0-6V6" className="stroke-signal" {...line} strokeWidth={2.5} />
        <rect x={-5} y={13} width={10} height={14} className="fill-signal" />
      </g>
    </Drawing>
  );
}

export const diagrams = { azimuth: Azimuth, elevation: Elevation, skew: Skew };

/** The three settings side by side, in place of the 3D dish. */
export function DishDiagrams({ pose, target }: { pose: Pose; target: Pose }) {
  const t = useTranslations("align");
  return (
    <div className="grid w-full grid-cols-3 gap-4 sm:gap-8">
      {(["azimuth", "elevation", "skew"] as const).map((key) => {
        const Diagram = diagrams[key];
        return (
          <figure key={key} className="mx-auto w-full max-w-52 text-center">
            <Diagram angle={pose[key]} target={target[key]} />
            <figcaption className="text-sm">
              <span className="text-muted">{t(`numbers.${key}`)}</span>{" "}
              <Ltr className="font-bold">{formatAngle(pose[key])}</Ltr>
            </figcaption>
          </figure>
        );
      })}
    </div>
  );
}
