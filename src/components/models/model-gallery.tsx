"use client";

import { useLocale, useTranslations } from "next-intl";
import { useState } from "react";
import { isolate, withUnit } from "@/lib/format";
import { MODELS } from "@/models/catalog";
import { LANDMARKS } from "@/models/landmarks";
import type { Shown } from "./model-scene";
import { ModelViewer } from "./model-viewer";

const CRAFT = MODELS.map((model) => ({ ...model, shown: { kind: "craft", id: model.id } satisfies Shown }));
const PLACES = LANDMARKS.map((place) => ({ ...place, shown: { kind: "landmark", id: place.id } satisfies Shown }));
const ALL = [...CRAFT, ...PLACES];

const GROUPS = [
  { key: "own", entries: CRAFT.filter(({ kind }) => kind === "own") },
  { key: "family", entries: CRAFT.filter(({ kind }) => kind === "family") },
  { key: "general", entries: CRAFT.filter(({ kind }) => kind === "general") },
  { key: "iran", entries: PLACES.filter(({ country }) => country === "IR") },
  { key: "world", entries: PLACES.filter(({ country }) => country !== "IR") },
] as const;

/** Every model, one at a time. The address names the one that is shown, so that it can be shared. */
export function ModelGallery({ start }: { start: string }) {
  const t = useTranslations("models");
  const isPersian = useLocale() === "fa";
  const [id, setId] = useState(start);
  const entry = ALL.find((other) => other.id === id) ?? CRAFT[0]!;
  const nameOf = (item: { nameEn: string; nameFa: string }) => (isPersian ? item.nameFa : item.nameEn);
  const name = nameOf(entry);

  return (
    <div className="grid gap-x-8 gap-y-6 lg:grid-cols-[1fr_20rem]">
      <figure className="z-10 bg-night max-lg:sticky max-lg:top-0 max-lg:-mx-4 max-lg:border-b max-lg:border-line max-lg:pb-3 lg:order-last lg:col-start-1 lg:row-start-1">
        <ModelViewer key={entry.shown.kind} shown={entry.shown} label={t("viewer", { name })} className="h-72 bg-night sm:h-96 lg:h-[36rem]" />
        <figcaption aria-live="polite" className="mt-3 max-lg:px-4">
          <span className="block text-xl font-bold">{name}</span>
          <span className="text-sm text-muted">
            {"height" in entry
              ? t("place", { city: isPersian ? entry.cityFa : entry.cityEn, height: isolate(withUnit(entry.height, "m")) })
              : t(`note.${entry.kind}`)}
          </span>
        </figcaption>
      </figure>
      <div className="space-y-8 lg:col-start-2 lg:row-start-1 lg:max-h-[42rem] lg:overflow-y-auto lg:pe-2">
        {GROUPS.map(({ key, entries }) => (
          <section key={key} aria-labelledby={`models-${key}`}>
            <h2 id={`models-${key}`} className="text-lg font-bold">
              {t(`groups.${key}`)}
            </h2>
            <ul className="mt-3 flex flex-wrap gap-2">
              {entries.map((item) => (
                <li key={item.id}>
                  <button
                    type="button"
                    aria-pressed={item.id === entry.id}
                    onClick={() => {
                      setId(item.id);
                      window.history.replaceState(null, "", `?m=${item.id}`);
                    }}
                    className="min-h-11 cursor-pointer rounded-sm border border-line bg-panel px-3 py-2 text-start hover:border-muted aria-pressed:border-signal aria-pressed:text-signal"
                  >
                    {nameOf(item)}
                    {"cityFa" in item && <span className="block text-sm text-muted">{isPersian ? item.cityFa : item.cityEn}</span>}
                  </button>
                </li>
              ))}
            </ul>
          </section>
        ))}
      </div>
    </div>
  );
}
