"use client";

import { useTranslations } from "next-intl";
import { useEffect, useState } from "react";
import { below, motionAt } from "../film/paths";
import { formatAltitude, formatAngle, windOf } from "@/lib/format";
import type { Above, Swarm } from "@/lib/sky/swarm";
import { useSavedPlace } from "@/state/observer";
import { usePlaceName } from "../city-picker";
import { Ltr, styles } from "../ui";
import type { Watched } from "./swarm-watcher";

const FIRST = 6;
const EARTH_KM = 6371;

/** Where a satellite can be seen from the city: its height over the horizon, and the direction to look. */
function Direction({ azimuth, elevation }: Above) {
  const t = useTranslations("look");
  return (
    <>
      <Ltr>{formatAngle(elevation)}</Ltr> {t(`winds.${windOf(azimuth)}`)}
    </>
  );
}

type OverheadProps = {
  watched: Watched | null;
  /** The satellites that are asked about: 1 for each. */
  shown: Uint8Array;
  /** How many there are in all, with those whose place is not known. */
  total: number;
  onSelect: (slug: string | null, id: number) => void;
};

/** Which of these satellites are above the visitor's city now, the highest first. */
export function Overhead({ watched, shown, total, onSelect }: OverheadProps) {
  const t = useTranslations("explorer");
  const place = useSavedPlace();
  const placeName = usePlaceName();
  const [rows, setRows] = useState(FIRST);
  if (!watched || watched.swarm.count !== shown.length) return null;
  const { swarm, above } = watched;
  const known = shown.reduce((sum, one) => sum + one, 0);
  const here = above?.filter(({ index }) => shown[index]) ?? [];
  return (
    <section aria-label={t("overhead")} className="rounded-sm border border-line bg-panel/60 p-3">
      {known === 0 ? (
        <p className="text-sm text-muted">{t("noPlaces")}</p>
      ) : !place || !above ? (
        <p className="text-sm text-muted">{t("overheadNeedsCity")}</p>
      ) : (
        <>
          <p className="leading-snug font-bold">
            {t.rich("overheadCount", {
              count: here.length.toLocaleString("en"),
              place: placeName(place),
              n: (text) => <span className="text-2xl text-signal">{text}</span>,
            })}
          </p>
          {here.length > 0 && (
            <ul className="mt-2 divide-y divide-line">
              {here.slice(0, rows).map((one) => (
                <li key={swarm.ids[one.index]}>
                  <button
                    type="button"
                    onClick={() => onSelect(swarm.slugs[one.index]!, swarm.ids[one.index]!)}
                    className="flex min-h-11 w-full cursor-pointer items-center gap-3 py-1 text-start hover:text-signal"
                  >
                    <bdi className="min-w-0 grow">{swarm.names[one.index]}</bdi>
                    <span className="shrink-0 text-sm text-muted">
                      <Direction {...one} />
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          )}
          {here.length > rows && (
            <button type="button" onClick={() => setRows(rows + 50)} className={`min-h-11 cursor-pointer text-sm ${styles.link}`}>
              {t("more")}
            </button>
          )}
        </>
      )}
      {known > 0 && (
        <p className="mt-2 text-sm text-muted">
          {known >= total ? t("allPlaces") : t("somePlaces", { known: known.toLocaleString("en"), total: total.toLocaleString("en") })}
        </p>
      )}
    </section>
  );
}

type FlightProps = {
  swarm: Swarm;
  index: number;
  above: readonly Above[] | null;
  /** The moment that the scene shows. */
  moment: () => number;
  isFast: boolean;
  /** Lets time run faster in the scene, where there is one that moves. */
  onFast: ((isFast: boolean) => void) | null;
};

/** How a satellite moves at the moment that the scene shows. */
export function Flight({ swarm, index, above, moment, isFast, onFast }: FlightProps) {
  const t = useTranslations("explorer");
  const place = useSavedPlace();
  const placeName = usePlaceName();
  const [at, setAt] = useState(() => moment());
  useEffect(() => {
    const timer = setInterval(() => setAt(moment()), 1000);
    return () => clearInterval(timer);
  }, [moment]);
  const motion = motionAt((time) => swarm.at(index, time), at);
  if (!motion) return null;
  const { lat, lon } = below(motion.at);
  const seen = above?.find((one) => one.index === index);
  const facts = [
    ["height", formatAltitude(Math.hypot(...motion.at) - EARTH_KM)],
    ["speed", `${motion.speed.toFixed(1)} km/s`],
    ["around", motion.period < 7200 * 2 ? `${Math.round(motion.period / 60)} min` : `${(motion.period / 3600).toFixed(1)} h`],
    ["over", `${Math.abs(lat).toFixed(1)}°${lat < 0 ? "S" : "N"} ${Math.abs(lon).toFixed(1)}°${lon < 0 ? "W" : "E"}`],
  ] as const;
  return (
    <section aria-label={t("flight")} className="mt-4 rounded-sm border border-line bg-panel/60 p-3">
      <dl className="grid grid-cols-2 gap-x-4 gap-y-2">
        {facts.map(([name, value]) => (
          <div key={name}>
            <dt className="text-sm text-muted">{t(name)}</dt>
            <dd className="font-bold tabular-nums">
              <Ltr>{value}</Ltr>
            </dd>
          </div>
        ))}
      </dl>
      {place && above && !isFast && (
        <p className="mt-3">
          {seen ? (
            <>
              <span className="font-bold text-signal">{t("isAbove", { place: placeName(place) })}</span> <Direction {...seen} />
            </>
          ) : (
            t("isBelow", { place: placeName(place) })
          )}
        </p>
      )}
      {onFast && (
        <button type="button" onClick={() => onFast(!isFast)} className={`mt-3 w-full ${styles.secondary}`}>
          {t(isFast ? "realSpeed" : "fast")}
        </button>
      )}
      <p className="mt-2 text-sm text-muted">{t(isFast ? "isAhead" : "isReal")}</p>
    </section>
  );
}
