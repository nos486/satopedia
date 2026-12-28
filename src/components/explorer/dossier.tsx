"use client";

import { useLocale, useTranslations } from "next-intl";
import { formatPosition, isolate, localName } from "@/lib/format";
import { wrapLongitude, type SatelliteDetails, type SatelliteSummary } from "@/lib/satellites";
import { MODELS, modelFor } from "@/models/catalog";
import { LookFromHere } from "../look-from-here";
import { SatelliteFile } from "../satellite-file";
import { Ltr, styles } from "../ui";

type Props = {
  details: SatelliteDetails;
  /** The others at its position. */
  neighbours: readonly SatelliteSummary[];
  onSelect: (slug: string) => void;
  /** Shows its signal in the scene, or null where there is no scene. */
  onSignal: (() => void) | null;
  /** Whether the scene shows a model of it. */
  hasModel: boolean;
};

/** Everything about a satellite, beside its model in the scene. */
export default function Dossier({ details, neighbours, onSelect, onSignal, hasModel }: Props) {
  const t = useTranslations("explorer");
  const locale = useLocale();
  const { orbitalPosition } = details;
  const model = modelFor(details);
  return (
    <div className="space-y-6">
      {orbitalPosition !== null && (
        <div>
          <LookFromHere position={orbitalPosition} />
          {onSignal && (
            <button type="button" onClick={onSignal} className={`mt-4 w-full ${styles.secondary}`}>
              {t("signal")}
            </button>
          )}
        </div>
      )}
      <SatelliteFile details={details} />
      {hasModel && (
        <p className="text-sm text-muted">
          {t(`model.${model.fit}`, { model: isolate(localName(MODELS.find(({ id }) => id === model.id)!, locale)) })}
        </p>
      )}
      {neighbours.length > 0 && orbitalPosition !== null && (
        <section>
          <h3 className="font-bold">
            {t("neighbours")} <Ltr>{formatPosition(wrapLongitude(orbitalPosition))}</Ltr>
          </h3>
          <ul className="mt-2 flex flex-wrap gap-2">
            {neighbours.map((other) => (
              <li key={other.slug}>
                <button type="button" onClick={() => onSelect(other.slug)} className="min-h-10 cursor-pointer rounded-sm border border-line bg-panel px-3 hover:border-ink">
                  <bdi>{localName(other, locale)}</bdi>
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
