import { bindings, defineConfig, defineWorker, triggers } from "cf/config";
import { DATABASE_ID } from "./database.config.ts";
import { CATCH_UP_SCHEDULE, CELESTRAK_SCHEDULE, GCAT_SCHEDULE } from "./schedule.config.ts";

export default defineConfig({
  worker: defineWorker({
    name: "satopedia",
    entrypoint: "./src/worker.ts",
    compatibilityDate: "2026-12-01",
    assets: {
      htmlHandling: "none",
      notFoundHandling: "none",
      runWorkerFirst: ["/*", "!/_next/static/*", "!/*/_next/static/*"],
    },
    triggers: [
      triggers.scheduled({ schedule: CELESTRAK_SCHEDULE }),
      triggers.scheduled({ schedule: CATCH_UP_SCHEDULE }),
      triggers.scheduled({ schedule: GCAT_SCHEDULE }),
    ],
    env: {
      ASSETS: bindings.assets(),
      DB: bindings.d1({ id: DATABASE_ID, name: "satopedia" }),
    },
  }),
});
