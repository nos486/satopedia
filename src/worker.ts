import { drizzle } from "drizzle-orm/d1";
import handler from "vinext/server/fetch-handler";
import * as schema from "@/db/schema";
import { runScheduledSync } from "@/server/sync/run";
import { GCAT_SCHEDULE } from "../schedule.config";

export * from "vinext/server/fetch-handler";

export default {
  ...handler,
  async scheduled(controller, env) {
    const source = controller.cron === GCAT_SCHEDULE ? "gcat" : "celestrak";
    const result = await runScheduledSync(drizzle(env.DB, { schema }), source);
    console.log(`${source} sync`, JSON.stringify(result));
  },
} satisfies ExportedHandler<Env>;
