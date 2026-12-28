import { useTranslations } from "next-intl";

const EARTH_RADIUS = 1;
const ORBIT_RADIUS = 42164 / 6378.137; // geostationary radius in Earth radii
const TICKS = Array.from({ length: 36 }, (_, i) => i * 10);

/** Earth and the geostationary orbit to scale, seen from above the North Pole. */
export function OrbitDiagram() {
  const t = useTranslations("home");

  return (
    <figure>
      <svg viewBox="-7.2 -7.2 14.4 14.4" role="img" aria-label={t("diagramAlt")} className="mx-auto w-full max-w-md">
        <circle r={ORBIT_RADIUS} fill="none" className="stroke-signal" strokeWidth={0.05} />
        {TICKS.map((degrees) => (
          <line
            key={degrees}
            x1={ORBIT_RADIUS}
            x2={ORBIT_RADIUS + (degrees % 30 === 0 ? 0.45 : 0.2)}
            transform={`rotate(${degrees})`}
            className="stroke-muted"
            strokeWidth={0.04}
          />
        ))}
        <circle r={EARTH_RADIUS} className="fill-earth" />
      </svg>
      <figcaption className="mx-auto mt-4 max-w-md text-sm text-muted">{t("diagramCaption")}</figcaption>
    </figure>
  );
}
