import { sql } from "drizzle-orm";
import type { Db } from "@/db";
import { UPLOAD_PREFIX } from "./content";

// Parents first, so the file can be loaded from top to bottom. Accounts and sessions are left out on purpose.
const TABLES = ["satellites", "transponders", "channels", "coverage", "audit_log", "review_items", "orbits", "spacecraft", "articles", "content", "photos"] as const;
const PAGE = 500;
const PHOTO_PAGE = 5; // a photo can have more than a megabyte

function toSql(value: unknown): string {
  if (value === null || value === undefined) return "NULL";
  if (typeof value === "number") return String(value);
  if (Array.isArray(value)) return `X'${Buffer.from(value).toString("hex")}'`; // a blob
  return `'${String(value).replaceAll("'", "''")}'`;
}

/** The site's data as SQL that restores it into an empty, migrated database. */
export async function* dumpDatabase(db: Db): AsyncGenerator<string> {
  for (const table of TABLES) {
    // Copies from Commons are left out: the site fetches them again by itself.
    const [filter, page] = table === "photos" ? [sql`AND name LIKE ${`${UPLOAD_PREFIX}%`}`, PHOTO_PAGE] : [sql``, PAGE];
    let lastRowId = 0;
    for (;;) {
      const rows = await db.all<Record<string, unknown>>(
        sql`SELECT rowid AS _rowid, * FROM ${sql.identifier(table)} WHERE rowid > ${lastRowId} ${filter} ORDER BY rowid LIMIT ${page}`,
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
