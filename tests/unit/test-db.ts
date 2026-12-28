import { readdirSync, readFileSync } from "node:fs";
import { drizzle } from "drizzle-orm/d1";
import { Miniflare } from "miniflare";
import { afterAll, beforeAll, beforeEach } from "vitest";
import type { Db } from "@/db";
import * as schema from "@/db/schema";

const migrations = readdirSync("migrations")
  .filter((file) => file.endsWith(".sql"))
  .sort()
  .flatMap((file) => readFileSync(`migrations/${file}`, "utf8").split("--> statement-breakpoint"));

/** A real local D1 database, emptied before every test. */
export function setUpTestDb(): { db: Db; run: (statements: string[]) => Promise<void> } {
  const context = {} as { db: Db; run: (statements: string[]) => Promise<void> };
  let miniflare: Miniflare;

  beforeAll(async () => {
    miniflare = new Miniflare({
      workers: [
        {
          config: {
            name: "test",
            compatibilityDate: "2026-12-01",
            env: { DB: { type: "d1", id: "test" } },
            manifest: {
              mainModule: "index.js",
              modules: { "index.js": { type: "esm", contents: "export default {}" } },
            },
          },
        },
      ],
    });
    const d1 = await miniflare.getD1Database("DB");
    context.run = async (statements) => void (await d1.batch(statements.map((statement) => d1.prepare(statement))));
    await context.run(migrations);
    context.db = drizzle(d1 as never, { schema });
  });
  beforeEach(() =>
    context.run(
      ["content", "spacecraft", "articles", "photos", "coverage", "channels", "transponders", "satellites", "audit_log", "sessions", "admin_users", "login_attempts", "sync_runs", "review_items", "orbits", "sky_orbits"].map(
        (table) => `DELETE FROM ${table}`,
      ),
    ),
  );
  afterAll(() => miniflare.dispose());
  return context;
}
