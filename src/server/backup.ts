import { sql } from "drizzle-orm";
import type { Db } from "@/db";

// Parents first, so the file can be loaded from top to bottom. Accounts and sessions are left out on purpose.
const TABLES = ["satellites", "transponders", "channels", "coverage", "audit_log", "review_items", "orbits"] as const;
const PAGE = 500;

function toSql(value: unknown): string {
  if (value === null || value === undefined) return "NULL";
  if (typeof value === "number") return String(value);
  return `'${String(value).replaceAll("'", "''")}'`;
}

/** The site's data as SQL that restores it into an empty, migrated database. */
export async function* dumpDatabase(db: Db): AsyncGenerator<string> {
  for (const table of TABLES) {
    let lastRowId = 0;
    for (;;) {
      const rows = await db.all<Record<string, unknown>>(
        sql`SELECT rowid AS _rowid, * FROM ${sql.identifier(table)} WHERE rowid > ${lastRowId} ORDER BY rowid LIMIT ${PAGE}`,
      );
      if (rows.length === 0) break;
      lastRowId = Number(rows.at(-1)!._rowid);
      yield rows
        .map(({ _rowid, ...row }) => {
          const names = Object.keys(row).map((name) => `"${name}"`);
          return `INSERT INTO "${table}" (${names.join(", ")}) VALUES (${Object.values(row).map(toSql).join(", ")});\n`;
        })
        .join("");
    }
  }
}
