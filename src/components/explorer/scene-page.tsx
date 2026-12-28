import { useTranslations } from "next-intl";
import type { SatelliteDetails } from "@/lib/satellites";
import { ClientMessages } from "../client-messages";
import { FILE_MESSAGES } from "../satellite-file";
import { Explorer } from "./explorer";
import { SceneMenu } from "./scene-menu";

/** The whole page of the scene. Each address opens it at another place: the orbits, the list, the sky, or a satellite. */
export function ScenePage(props: { title?: string; start?: "space" | "list" | "eye"; opened?: SatelliteDetails }) {
  const t = useTranslations("home");
  return (
    <main id="main" tabIndex={-1} className="outline-none">
      <ClientMessages of={["explorer", "layers", "place", "satellitePicker", "suggestions", "look", "sky", "scene", ...FILE_MESSAGES]}>
        <Explorer title={props.title ?? t("title")} menu={<SceneMenu />} start={props.start} opened={props.opened} />
      </ClientMessages>
    </main>
  );
}
