"use client";

import { useLocale, useTranslations } from "next-intl";
import { useMemo, useState } from "react";
import { loadCities, nearestCity, type SearchableCity } from "@/lib/cities";
import { formatCoordinates, localName } from "@/lib/format";
import { searchItems } from "@/lib/search";
import { useObserver, useSavedPlace, type Place } from "@/state/observer";
import { Combobox } from "./combobox";
import { Ltr, styles } from "./ui";

/** The place for a point: named after a near city, but with the point's own coordinates. */
export async function placeAt(lat: number, lon: number, withinKm = 40): Promise<Place> {
  const city = await loadCities().then(
    (cities) => nearestCity(cities, lat, lon, withinKm),
    () => null,
  );
  return { nameEn: city?.nameEn ?? null, nameFa: city?.nameFa ?? null, country: city?.country ?? null, lat, lon };
}

export function usePlaceName(): (place: Place) => string {
  const locale = useLocale();
  return ({ nameEn, nameFa, lat, lon }) => (nameEn ? localName({ nameEn, nameFa }, locale) : formatCoordinates(lat, lon));
}

/** `compact` is a single row for a place over a picture: the field with a button beside it. */
export function CityPicker({ compact = false }: { compact?: boolean }) {
  const t = useTranslations("place");
  const locale = useLocale();
  const place = useSavedPlace();
  const placeName = usePlaceName();
  const setPlace = useObserver((state) => state.setPlace);
  const [cities, setCities] = useState<SearchableCity[] | "failed" | null>(null);
  const [gps, setGps] = useState<"idle" | "asking" | "failed">("idle");
  const countries = useMemo(() => new Intl.DisplayNames([locale], { type: "region" }), [locale]);

  const load = () => void loadCities().then(setCities, () => setCities("failed"));

  function locate() {
    if (!navigator.geolocation) return setGps("failed");
    setGps("asking");
    navigator.geolocation.getCurrentPosition(
      async ({ coords }) => {
        setPlace(await placeAt(coords.latitude, coords.longitude));
        setGps("idle");
      },
      () => setGps("failed"),
      { timeout: 15_000, maximumAge: 600_000 },
    );
  }

  const failure = (
    <p role="status" className={`text-sm text-alert ${compact && gps === "failed" ? "bg-night/90 px-3 py-1" : ""}`}>
      {gps === "failed" && t("locateFailed")}
    </p>
  );
  const field = (
      <Combobox
        label={t("label")}
        placeholder={compact ? t("label") : t("placeholder")}
        chosen={place ? placeName(place) : ""}
        onFocus={load}
        search={(query) =>
          Array.isArray(cities) && query.trim() ? searchItems(cities, (city) => city.keys, query, 8) : []
        }
        itemKey={(city) => `${city.nameEn} ${city.lat} ${city.lon}`}
        renderItem={(city) => (
          <span className="flex justify-between gap-4">
            <bdi>{localName(city, locale)}</bdi>
            <bdi className="text-end text-sm text-muted">{countries.of(city.country)}</bdi>
          </span>
        )}
        onChoose={({ keys: _keys, ...city }) => setPlace(city)}
        message={(query, found) => {
          if (cities === "failed") return t("failed");
          if (!query.trim()) return t("hint");
          if (!cities) return t("loading");
          return found === 0 ? t("none") : null;
        }}
      />
  );

  if (compact) {
    return (
      <div>
        <div className="flex gap-2 [&_label]:sr-only [&>div]:grow">
          {field}
          <button
            type="button"
            onClick={locate}
            disabled={gps === "asking"}
            aria-label={gps === "asking" ? t("locating") : t("locate")}
            className="grid size-12 shrink-0 cursor-pointer place-items-center rounded-sm border border-muted bg-panel hover:border-ink disabled:cursor-default disabled:opacity-50"
          >
            <svg viewBox="0 0 24 24" aria-hidden className="size-6 fill-none stroke-ink stroke-2">
              <circle cx="12" cy="12" r="6" />
              <path d="M12 2v5m0 10v5M2 12h5m10 0h5" />
            </svg>
          </button>
        </div>
        {failure}
      </div>
    );
  }
  return (
    <div>
      {field}
      <p className="mt-2 flex flex-wrap items-center gap-x-4 text-sm text-muted">
        <button type="button" onClick={locate} disabled={gps === "asking"} className={`cursor-pointer py-2 ${styles.link}`}>
          {gps === "asking" ? t("locating") : t("locate")}
        </button>
        {place?.nameEn && <Ltr>{formatCoordinates(place.lat, place.lon)}</Ltr>}
      </p>
      {failure}
    </div>
  );
}
