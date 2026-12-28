"use client";

import { useTranslations } from "next-intl";
import type { ReactNode } from "react";
import { formatAngle } from "@/lib/format";
import type { Pose } from "@/lib/signal";
import { Ltr } from "../ui";

const line = { fill: "none", strokeWidth: 1.5, strokeLinecap: "round" } as const;

/** The three settings from above, from the side and from behind. A dashed line marks the target. */
export function DishDiagrams({ pose, target }: { pose: Pose; target: Pose }) {
  const t = useTranslations("align");
  const tLook = useTranslations("look");
  return (
    <div className="grid gap-6 sm:grid-cols-3">
      <Diagram title={t("diagrams.azimuth")} value={pose.azimuth}>
        <circle r={38} className="stroke-muted" {...line} />
        {(["n", "e", "s", "w"] as const).map((wind, i) => (
          <text key={wind} transform={`rotate(${i * 90}) translate(0 -43) rotate(${-i * 90})`} className="fill-ink text-[7px]" textAnchor="middle" dominantBaseline="middle">
            {t(`compass.${wind}`)}
          </text>
        ))}
        {Array.from({ length: 36 }, (_, i) => (
          <path key={i} d={i % 9 === 0 ? "M0-38v6" : "M0-38v3"} transform={`rotate(${i * 10})`} className="stroke-muted" strokeWidth={0.7} />
        ))}
        <path d="M0 0V-36" strokeDasharray="3 3" transform={`rotate(${target.azimuth})`} className="stroke-ink" {...line} />
        <g transform={`rotate(${pose.azimuth})`}>
          <path d="M0 0V-30" className="stroke-signal" {...line} strokeWidth={2.5} />
          <path d="M-11-3Q0 5 11-3" className="stroke-signal" {...line} strokeWidth={3} />
        </g>
      </Diagram>

      <Diagram title={t("diagrams.elevation")} value={pose.elevation}>
        <path d="M-44 30H44" className="stroke-muted" {...line} />
        <path d="M-25 30V10" className="stroke-muted" {...line} strokeWidth={3} />
        <g transform="translate(-25 10)">
          <path d="M0 0H64" strokeDasharray="1 3" className="stroke-muted" {...line} />
          <path d="M0 0H64" strokeDasharray="3 3" transform={`rotate(${-target.elevation})`} className="stroke-ink" {...line} />
          <g transform={`rotate(${-pose.elevation})`}>
            <path d="M0 0H56" className="stroke-signal" {...line} strokeWidth={2.5} />
            <path d="M4-13Q-4 0 4 13" className="stroke-signal" {...line} strokeWidth={3} />
          </g>
        </g>
      </Diagram>

      <Diagram title={t("diagrams.skew")} value={pose.skew} note={t("diagrams.fromBehind")}>
        <circle r={34} className="stroke-muted" {...line} />
        <path d="M0-42V42" strokeDasharray="1 3" className="stroke-muted" {...line} />
        <path d="M0-34V34" strokeDasharray="3 3" transform={`rotate(${target.skew})`} className="stroke-ink" {...line} />
        <g transform={`rotate(${pose.skew})`}>
          <circle r={13} className="fill-panel stroke-signal" strokeWidth={2.5} />
          <path d="M0-28V-13M0-6V6" className="stroke-signal" {...line} strokeWidth={2.5} />
          <rect x={-5} y={13} width={10} height={14} className="fill-signal" />
        </g>
      </Diagram>
      <p className="sr-only">
        {(["azimuth", "elevation", "skew"] as const).map((key) => (
          <span key={key}>
            {tLook(key)} {formatAngle(target[key])}{" "}
          </span>
        ))}
      </p>
    </div>
  );
}

function Diagram({ title, value, note, children }: { title: string; value: number; note?: string; children: ReactNode }) {
  return (
    <figure className="text-center">
      <svg viewBox="-50 -50 100 100" aria-hidden className="mx-auto w-full max-w-52">
        {children}
      </svg>
      <figcaption>
        <span className="text-muted">{title}</span> <Ltr className="font-bold">{formatAngle(value)}</Ltr>
        {note && <span className="block text-sm text-muted">{note}</span>}
      </figcaption>
    </figure>
  );
}
