"use client";

import { useLocale, useTranslations } from "next-intl";
import { useMemo } from "react";
import { formatPosition, localName } from "@/lib/format";
import type { SatelliteSummary } from "@/lib/satellites";
import { normalize, searchItems } from "@/lib/search";
import { useSatellites } from "@/state/satellites";
import { Combobox } from "./combobox";
import { Ltr } from "./ui";

export const satelliteKeys = (s: SatelliteSummary) =>
  [s.nameEn, s.nameFa ?? "", s.operator, formatPosition(s.orbitalPosition), String(s.orbitalPosition)]
    .filter(Boolean)
    .map(normalize);

export function SatellitePicker({
  chosen,
  onChoose,
}: {
  chosen: SatelliteSummary | null;
  onChoose: (satellite: SatelliteSummary) => void;
}) {
  const t = useTranslations("satellitePicker");
  const locale = useLocale();
  const list = useSatellites();
  const searchable = useMemo(
    () =>
      list.state === "ready"
        ? list.satellites.filter((s) => s.status !== "retired").map((satellite) => ({ satellite, keys: satelliteKeys(satellite) }))
        : [],
    [list],
  );

  return (
    <Combobox
      label={t("label")}
      placeholder={t("placeholder")}
      chosen={chosen ? localName(chosen, locale) : ""}
      search={(query) => searchItems(searchable, (item) => item.keys, query, query.trim() ? 12 : 100)}
      itemKey={({ satellite }) => satellite.slug}
      renderItem={({ satellite }) => (
        <span className="flex justify-between gap-4">
          <bdi>{localName(satellite, locale)}</bdi>
          <Ltr className="text-muted">{formatPosition(satellite.orbitalPosition)}</Ltr>
        </span>
      )}
      onChoose={({ satellite }) => onChoose(satellite)}
      message={(_query, found) => {
        if (list.state === "loading") return t("loading");
        if (list.state === "failed") return t("failed");
        if (list.satellites.length === 0) return t("empty");
        return found === 0 ? t("none") : null;
      }}
    />
  );
}
