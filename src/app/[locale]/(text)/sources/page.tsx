import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { Ltr, PageIntro, styles } from "@/components/ui";
import { readSources } from "@/server/public";

export const dynamic = "force-dynamic";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("sources");
  return { title: t("title"), description: t("intro") };
}

/** What the site is built from, with the licences that ask to be named. */
const CREDITS = [
  { key: "gcat", name: "GCAT (J. McDowell, planet4589.org/space/gcat)", url: "https://planet4589.org/space/gcat", license: "CC BY 4.0", licenseUrl: "https://creativecommons.org/licenses/by/4.0/" },
  { key: "celestrak", name: "CelesTrak", url: "https://celestrak.org", license: null, licenseUrl: null },
  { key: "wikimedia", name: "Wikipedia, Wikimedia Commons, Wikidata", url: "https://www.wikimedia.org", license: "CC BY-SA 4.0", licenseUrl: "https://creativecommons.org/licenses/by-sa/4.0/" },
  { key: "geonames", name: "GeoNames", url: "https://www.geonames.org", license: "CC BY 4.0", licenseUrl: "https://creativecommons.org/licenses/by/4.0/" },
  { key: "iranCities", name: "@code-plate/iran-cities", url: "https://www.npmjs.com/package/@code-plate/iran-cities", license: "MIT", licenseUrl: null },
  { key: "cldr", name: "Unicode CLDR", url: "https://cldr.unicode.org", license: "Unicode License v3", licenseUrl: "https://www.unicode.org/license.txt" },
  { key: "naturalEarth", name: "Natural Earth", url: "https://www.naturalearthdata.com", license: null, licenseUrl: null },
  { key: "nasa", name: "NASA Visible Earth", url: "https://visibleearth.nasa.gov", license: null, licenseUrl: null },
  { key: "sentinel", name: "Sentinel-2 cloudless 2016 (EOX IT Services GmbH)", url: "https://s2maps.eu", license: "CC BY 4.0", licenseUrl: "https://creativecommons.org/licenses/by/4.0/" },
  { key: "terrain", name: "Terrain Tiles (Mapzen, AWS Open Data)", url: "https://registry.opendata.aws/terrain-tiles", license: "Attribution", licenseUrl: "https://github.com/tilezen/joerd/blob/master/docs/attribution.md" },
  { key: "iss", name: "NASA ISS trajectory data", url: "https://nasa-public-data.s3.amazonaws.com/iss-coords/current/ISS_OEM/ISS.OEM_J2K_EPH.txt", license: null, licenseUrl: null },
  { key: "satnogs", name: "SatNOGS DB (Libre Space Foundation)", url: "https://db.satnogs.org/", license: "CC BY-SA 4.0", licenseUrl: "https://creativecommons.org/licenses/by-sa/4.0/" },
  { key: "gps", name: "US Coast Guard Navigation Center", url: "https://navcen.uscg.gov/gps-nanus-almanacs-opsadvisories-sof", license: null, licenseUrl: null },
  { key: "gnss", name: "International GNSS Service, BKG", url: "https://igs.org/mgex/data-products", license: null, licenseUrl: null },
  { key: "starlink", name: "Latest Starlink & GPS TLEs (J. Simon, CelesTrak)", url: "https://huggingface.co/datasets/juliensimon/starlink-tle-latest", license: "CC BY 4.0", licenseUrl: "https://creativecommons.org/licenses/by/4.0/" },
  { key: "stars", name: "d3-celestial (O. Frohn)", url: "https://github.com/ofrohn/d3-celestial", license: "BSD 3-Clause", licenseUrl: "https://github.com/ofrohn/d3-celestial/blob/master/LICENSE" },
  { key: "vazirmatn", name: "Vazirmatn", url: "https://github.com/rastikerdar/vazirmatn", license: "SIL OFL 1.1", licenseUrl: "https://openfontlicense.org" },
] as const;

export default async function SourcesPage() {
  const [t, sources] = await Promise.all([getTranslations("sources"), readSources()]);
  // Many rows of one source can carry their own links; each source is named once per address.
  const listed = (sources ?? []).filter((source) => source.name);

  return (
    <>
      <PageIntro title={t("title")}>{t("intro")}</PageIntro>
      <dl className="border-t border-line">
        {CREDITS.map(({ key, name, url, license, licenseUrl }) => (
          <div key={key} className="grid gap-x-6 gap-y-1 border-b border-line py-4 sm:grid-cols-[1fr_1fr]">
            <dt>
              <a href={url} rel="noreferrer" className={styles.link}>
                <Ltr>{name}</Ltr>
              </a>
            </dt>
            <dd className="text-muted">
              {t(`credits.${key}`)}{" "}
              {license &&
                (licenseUrl ? (
                  <a href={licenseUrl} rel="noreferrer" className={styles.link}>
                    <Ltr>{license}</Ltr>
                  </a>
                ) : (
                  <Ltr>{license}</Ltr>
                ))}
            </dd>
          </div>
        ))}
      </dl>
      {listed.length > 0 && (
        <section className="mt-12">
          <h2 className="text-2xl font-bold">{t("rowsTitle")}</h2>
          <p className="mt-2 max-w-prose text-muted">{t("rowsIntro")}</p>
          <ul className="mt-4 space-y-2">
            {listed.map(({ name, url }) => (
              <li key={`${name} ${url}`}>
                {url ? (
                  <a href={url} rel="noreferrer" className={styles.link}>
                    <bdi>{name}</bdi>
                  </a>
                ) : (
                  <bdi>{name}</bdi>
                )}
              </li>
            ))}
          </ul>
        </section>
      )}
    </>
  );
}
