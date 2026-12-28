import { drizzle } from "drizzle-orm/d1";
import handler from "vinext/server/fetch-handler";
import * as schema from "@/db/schema";
import { dailySources, runScheduledSync } from "@/server/sync/run";
import { GCAT_SCHEDULE } from "../schedule.config";

export * from "vinext/server/fetch-handler";

export default {
  ...handler,
  async scheduled(controller, env) {
    const db = drizzle(env.DB, { schema });
    for (const source of controller.cron === GCAT_SCHEDULE ? (["gcat"] as const) : await dailySources(db)) {
      console.log(`${source} sync`, JSON.stringify(await runScheduledSync(db, source)));
    }
  },
} satisfies ExportedHandler<Env>;
