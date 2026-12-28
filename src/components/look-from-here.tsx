"use client";

import { useTranslations } from "next-intl";
import { Link } from "@/i18n/navigation";
import { formatAngle, windOf } from "@/lib/format";
import { look } from "@/lib/look";
import { useSavedPlace } from "@/state/observer";
import { usePlaceName } from "./city-picker";
import { Ltr, styles } from "./ui";

/** Where to look for a position from the visitor's saved city. */
export function LookFromHere({ position }: { position: number }) {
  const t = useTranslations("look");
  const place = useSavedPlace();
  const placeName = usePlaceName();

  if (!place) {
    return (
      <p className="text-muted">
        {t.rich("chooseCity", {
          link: (text) => (
            <Link href="/" className={styles.link}>
              {text}
            </Link>
          ),
        })}
      </p>
    );
  }
  const { azimuth, elevation } = look(place.lat, place.lon, position);
  const from = t("from", { place: placeName(place) });
  if (elevation < 0) {
    return (
      <p>
        {from} <span className="text-alert">{t("belowHorizon")}</span>
      </p>
    );
  }
  return (
    <div>
      <p className="text-muted">{from}</p>
      <dl className="mt-2 flex gap-10">
        <div>
          <dt className="text-sm text-muted">{t("azimuth")}</dt>
          <dd className="text-2xl font-bold">
            <Ltr>{formatAngle(azimuth)}</Ltr> <span className="text-base font-normal">{t(`winds.${windOf(azimuth)}`)}</span>
          </dd>
        </div>
        <div>
          <dt className="text-sm text-muted">{t("elevation")}</dt>
          <dd className="text-2xl font-bold">
            <Ltr>{formatAngle(elevation)}</Ltr>
          </dd>
        </div>
      </dl>
    </div>
  );
}
