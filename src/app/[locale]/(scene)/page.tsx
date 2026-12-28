import { SceneMenu } from "@/components/explorer/scene-menu";
import { ClientMessages } from "@/components/client-messages";
import { Explorer } from "@/components/explorer/explorer";
import { useTranslations } from "next-intl";

export default function HomePage() {
  const t = useTranslations("home");
  return (
    <main id="main" tabIndex={-1} className="outline-none">
      <ClientMessages of={["explorer", "layers", "kind", "layer", "layerNote", "place", "satellitePicker", "suggestions"]}>
        <Explorer title={t("title")} menu={<SceneMenu />} />
      </ClientMessages>
    </main>
  );
}
