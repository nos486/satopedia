"use client";

import { useLocale, useTranslations } from "next-intl";
import { useId, useState, type ReactNode } from "react";
import { KINDS, LAYERS, type Kind, type Layer } from "@/lib/kinds";
import { isolate } from "@/lib/format";
import { GROUPS } from "@/lib/groups";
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

/** Groups offered before the visitor asks for all of them. */
const BEST_KNOWN = 8;

export function nameOfGroup(id: string, locale: string) {
  const group = GROUPS.find((one) => one.id === id);
  return group ? group[locale === "fa" ? "fa" : "en"] : id;
}

/** One constellation, such as GPS or Starlink, or none in particular. */
export function GroupChoice(props: {
  value: string | null;
  onChange: (group: string | null) => void;
  offered: readonly { group: string; count: number }[];
}) {
  const t = useTranslations("layers");
  const locale = useLocale();
  const name = useId();
  const [isWhole, setIsWhole] = useState(false);
  if (props.offered.length === 0) return null;
  const offered = isWhole ? props.offered : props.offered.filter(({ group }, index) => index < BEST_KNOWN || group === props.value);
  return (
    <fieldset>
      <legend className="mb-2 text-sm text-muted">{t("group")}</legend>
      <div className="flex flex-wrap gap-2 text-sm">
        <Radio name={name} checked={props.value === null} onChoose={() => props.onChange(null)}>
          {t("everyGroup")}
        </Radio>
        {offered.map(({ group, count }) => (
          <Radio key={group} name={name} checked={props.value === group} onChoose={() => props.onChange(group)}>
            <bdi>{nameOfGroup(group, locale)}</bdi>
            <span className="font-normal text-muted">{count.toLocaleString("en")}</span>
          </Radio>
        ))}
        {offered.length < props.offered.length && (
          <button type="button" onClick={() => setIsWhole(true)} className="min-h-11 cursor-pointer px-3 text-signal underline">
            {t("moreGroups", { count: props.offered.length - offered.length })}
          </button>
        )}
      </div>
    </fieldset>
  );
}

/**
 * One layer of orbits, or all of them, with the highest at the top as in the sky. `counts` is null while unknown.
 * Layers in which nothing is left are not offered.
 */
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
        {LAYERS.toReversed()
          .filter((layer) => !props.counts || props.counts[layer] || layer === props.value)
          .map((layer) => (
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
