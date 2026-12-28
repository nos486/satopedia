"use client";

import { useTranslations } from "next-intl";
import { useId, type ReactNode } from "react";
import { KINDS, LAYERS, type Kind, type Layer } from "@/lib/kinds";
import { isolate } from "@/lib/format";
import { LAYER_COLORS } from "./layer-colors";

const choice =
  "flex min-h-11 cursor-pointer items-center gap-2 rounded-sm border border-line bg-panel px-3 hover:border-ink has-checked:border-signal has-checked:bg-line has-checked:font-bold has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-signal";

function Radio(props: { name: string; checked: boolean; onChoose: () => void; className?: string; children: ReactNode }) {
  return (
    <label className={`${choice} ${props.className ?? ""}`}>
      <input type="radio" name={props.name} checked={props.checked} onChange={props.onChoose} className="sr-only" />
      {props.children}
    </label>
  );
}

/** One kind of satellite, or all of them. Offers only the kinds in `available`, and the chosen one. */
export function KindChoice(props: { value: Kind | null; onChange: (kind: Kind | null) => void; available: ReadonlySet<Kind> }) {
  const t = useTranslations("layers");
  const kindName = useTranslations("kind");
  const name = useId();
  return (
    <fieldset>
      <legend className="mb-2 text-sm text-muted">{t("kind")}</legend>
      <div className="flex flex-wrap gap-2 text-sm">
        <Radio name={name} checked={props.value === null} onChoose={() => props.onChange(null)}>
          {t("everyKind")}
        </Radio>
        {KINDS.filter((kind) => props.available.has(kind) || kind === props.value).map((kind) => (
          <Radio key={kind} name={name} checked={props.value === kind} onChoose={() => props.onChange(kind)}>
            {kindName(kind)}
          </Radio>
        ))}
      </div>
    </fieldset>
  );
}

/** One layer of orbits, or all of them, with the highest at the top as in the sky. `counts` is null while unknown. */
export function LayerChoice(props: {
  value: Layer | null;
  onChange: (layer: Layer | null) => void;
  counts: Partial<Record<Layer, number>> | null;
}) {
  const t = useTranslations("layers");
  const layerName = useTranslations("layer");
  const layerNote = useTranslations("layerNote");
  const name = useId();
  return (
    <fieldset>
      <legend className="mb-2 text-sm text-muted">{t("layer")}</legend>
      <div className="grid gap-1.5">
        <Radio name={name} checked={props.value === null} onChoose={() => props.onChange(null)}>
          {t("everyLayer")}
        </Radio>
        {LAYERS.toReversed().map((layer) => (
          <Radio key={layer} name={name} checked={props.value === layer} onChoose={() => props.onChange(layer)}>
            <span aria-hidden className="h-7 w-1.5 shrink-0 rounded-full" style={{ backgroundColor: LAYER_COLORS[layer] }} />
            <span className="min-w-0 grow py-1.5 leading-snug">
              {layerName(layer)}
              <span className="block text-sm font-normal text-muted">{layerNote(layer).replace(/[\d,]+ km/g, isolate)}</span>
            </span>
            {props.counts && (
              <span className="text-sm font-normal text-muted">{(props.counts[layer] ?? 0).toLocaleString("en")}</span>
            )}
          </Radio>
        ))}
      </div>
    </fieldset>
  );
}
