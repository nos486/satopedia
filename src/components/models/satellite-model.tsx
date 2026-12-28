import { getLocale, getTranslations } from "next-intl/server";
import { Link } from "@/i18n/navigation";
import { MODELS, modelFor, type Modelled } from "@/models/catalog";
import { ClientMessages } from "../client-messages";
import { styles } from "../ui";
import { ModelViewer } from "./model-viewer";

/** The 3D model that fits a satellite, with a line that says how close it is to the real one. */
export async function SatelliteModel({ satellite }: { satellite: Modelled }) {
  const [t, locale] = await Promise.all([getTranslations("models"), getLocale()]);
  const { id, fit } = modelFor(satellite);
  const model = MODELS.find((entry) => entry.id === id)!;
  const name = locale === "fa" ? model.nameFa : model.nameEn;
  return (
    <figure>
      <ClientMessages of={["scene", "models"]}>
        <ModelViewer shown={{ kind: "craft", id }} label={t("viewer", { name })} className="h-72 bg-night" />
      </ClientMessages>
      <figcaption className="mt-2 text-sm text-muted">
        {t(`fit.${fit}`, { name })}{" "}
        <Link href={`/models?m=${id}`} className={styles.link}>
          {t("all")}
        </Link>
      </figcaption>
    </figure>
  );
}
