import { drizzle } from "drizzle-orm/d1";
import handler from "vinext/server/fetch-handler";
import * as schema from "@/db/schema";
import { catchUpSources, continueArticles, copyPhotos, dailySources, runScheduledSync } from "@/server/sync/run";
import { CATCH_UP_SCHEDULE, GCAT_SCHEDULE } from "../schedule.config";

export * from "vinext/server/fetch-handler";

export default {
  ...handler,
  async scheduled(controller, env) {
    const db = drizzle(env.DB, { schema });
    const sources =
      controller.cron === GCAT_SCHEDULE
        ? (["gcat", "wikimedia"] as const)
        : await (controller.cron === CATCH_UP_SCHEDULE ? catchUpSources : dailySources)(db);
    for (const source of sources) {
      console.log(`${source} sync`, JSON.stringify(await runScheduledSync(db, source)));
    }
    if (controller.cron === CATCH_UP_SCHEDULE) {
      await continueArticles(db);
      console.log("photos", await copyPhotos(db));
    }
  },
} satisfies ExportedHandler<Env>;
