import type { Metadata } from "next";
import { getLocale, getTranslations } from "next-intl/server";
import { photoAddress } from "@/components/article";
import { Notice, PageIntro, styles } from "@/components/ui";
import { Link } from "@/i18n/navigation";
import { ownerName } from "@/lib/country";
import { KINDS, LAYERS } from "@/lib/kinds";
import { EVERY_PAGE_SIZE, readEverySatellite, type EveryFilter } from "@/server/public";

export const dynamic = "force-dynamic";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("allSatellites");
  return { title: t("title"), description: t("intro") };
}

export default async function EverySatellitePage({ searchParams }: PageProps<"/[locale]/satellites/all">) {
  const [t, kindName, layerName, layerNote, locale, params] = await Promise.all([
    getTranslations("allSatellites"),
    getTranslations("kind"),
    getTranslations("layer"),
    getTranslations("layerNote"),
    getLocale(),
    searchParams,
  ]);
  const text = (key: string) => (typeof params[key] === "string" ? params[key].slice(0, 100) : "");
  const filter: EveryFilter = {
    q: text("q"),
    kind: KINDS.find((kind) => kind === text("kind")) ?? null,
    layer: LAYERS.find((layer) => layer === text("layer")) ?? null,
    country: text("country"),
  };
  const page = Math.min(10_000, Math.max(1, Math.floor(Number(text("page"))) || 1));
  const found = await readEverySatellite(filter, page);
  if (!found) {
    return (
      <>
        <PageIntro title={t("title")} />
        <Notice tone="alert">{(await getTranslations("satellites"))("unavailable")}</Notice>
      </>
    );
  }

  const countries = found.countries
    .map((code) => ({ value: code, label: ownerName(code, locale) }))
    .sort((a, b) => a.label.localeCompare(b.label, locale));
  const choices = [
    { name: "kind", options: KINDS.map((value) => ({ value, label: kindName(value) })) },
    { name: "layer", options: LAYERS.map((value) => ({ value, label: layerName(value) })) },
  ] as const;
  const pages = Math.max(1, Math.ceil(found.total / EVERY_PAGE_SIZE));
  const address = (changes: Partial<EveryFilter> & { page?: number }) => {
    const { page: to = 1, ...next } = { ...filter, ...changes };
    const search = new URLSearchParams(Object.entries(next).flatMap(([key, value]) => (value ? [[key, value]] : [])));
    if (to > 1) search.set("page", String(to));
    return `/satellites/all${search.size > 0 ? `?${search}` : ""}`;
  };

  return (
    <>
      <PageIntro title={t("title")}>{t("intro")}</PageIntro>
      <p className="-mt-4 mb-8">
        <Link href="/satellites" className={styles.link}>
          {t("dishList")}
        </Link>
      </p>
      {!found.hasOthers && <Notice>{t("notLoaded")}</Notice>}
      {choices.map(({ name, options }) => (
        <nav key={name} aria-label={t(`filters.${name}`)} className="mt-6">
          <h2 className={styles.label}>{t(`filters.${name}`)}</h2>
          <ul className="flex flex-wrap gap-2">
            {[{ value: null, label: t("filters.all") }, ...options].map(({ value, label }) => (
              <li key={label}>
                <Link
                  href={address({ [name]: value })}
                  scroll={false}
                  prefetch={false}
                  aria-current={filter[name] === value ? "true" : undefined}
                  className="block border border-line px-3 py-2 hover:border-signal aria-[current]:border-signal aria-[current]:bg-panel aria-[current]:font-bold"
                >
                  {label}
                </Link>
              </li>
            ))}
          </ul>
        </nav>
      ))}
      {filter.layer && <p className="mt-3 text-muted">{layerNote(filter.layer)}</p>}
      <form role="search" className="mt-6 flex flex-wrap items-end gap-4">
        <label className="block min-w-0 grow-[2] basis-full lg:basis-56">
          <span className={styles.label}>{t("filters.q")}</span>
          <input type="search" name="q" dir="auto" defaultValue={filter.q} className={styles.field} />
        </label>
        <label className="block min-w-0 grow basis-36">
          <span className={styles.label}>{t("filters.country")}</span>
          <select name="country" defaultValue={filter.country} className={styles.field}>
            <option value="">{t("filters.all")}</option>
            {countries.map(({ value, label }) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </select>
        </label>
        {filter.kind && <input type="hidden" name="kind" value={filter.kind} />}
        {filter.layer && <input type="hidden" name="layer" value={filter.layer} />}
        <button className={`${styles.primary} max-sm:grow`}>{t("filters.submit")}</button>
      </form>

      <p role="status" className="mt-6 text-muted">
        {t("count", { count: found.total.toLocaleString("en") })}
      </p>
      {found.rows.length === 0 ? (
        <p className="mt-4 text-lg">{t("empty")}</p>
      ) : (
        <ul className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {found.rows.map((row) => {
            const name = (locale === "fa" && row.nameFa) || row.name;
            const facts = [...row.kinds.map((kind) => kindName(kind)), row.layer && layerName(row.layer)].filter(Boolean);
            return (
              <li key={row.slug}>
                <Link href={`/satellites/${row.slug}`} prefetch={false} className="group block h-full bg-panel">
                  {row.photo && (
                    // eslint-disable-next-line @next/next/no-img-element -- the site's own copy, already small
                    <img src={photoAddress(row.photo)} alt="" loading="lazy" className="aspect-[3/2] w-full object-cover" />
                  )}
                  <span className="block p-4">
                    <span className="block text-lg font-bold group-hover:text-signal">
                      <bdi>{name}</bdi>
                    </span>
                    <span className="mt-1 block text-sm text-muted">{facts.join(" · ")}</span>
                    <span className="mt-1 block text-sm text-muted">
                      <bdi>{row.members === null ? row.operator : t("members", { count: row.members.toLocaleString("en") })}</bdi>
                    </span>
                  </span>
                </Link>
              </li>
            );
          })}
        </ul>
      )}
      {pages > 1 && (
        <nav className="mt-8 flex flex-wrap items-center gap-6">
          {page > 1 && (
            <Link href={address({ page: page - 1 })} className={styles.secondary}>
              {t("previous")}
            </Link>
          )}
          <span className="text-muted">{t("page", { page: String(page), pages: String(pages) })}</span>
          {page < pages && (
            <Link href={address({ page: page + 1 })} className={styles.secondary}>
              {t("next")}
            </Link>
          )}
        </nav>
      )}
    </>
  );
}
