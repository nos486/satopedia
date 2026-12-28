import { bindings, defineConfig, defineWorker } from "cf/config";
import { DATABASE_ID } from "./database.config.ts";

export default defineConfig({
  worker: defineWorker({
    name: "satopedia",
    entrypoint: "vinext/server/fetch-handler",
    compatibilityDate: "2026-12-01",
    assets: {
      htmlHandling: "none",
      notFoundHandling: "none",
      runWorkerFirst: ["/*", "!/_next/static/*", "!/*/_next/static/*"],
    },
    env: {
      ASSETS: bindings.assets(),
      DB: bindings.d1({ id: DATABASE_ID, name: "satopedia" }),
    },
  }),
});
