import { spawnSync } from "node:child_process";
import { DATABASE_ID } from "../database.config.ts";

// `npm run db:migrate` changes the live database; `npm run db:migrate:local` the one on this computer.
const local = process.argv.includes("--local");

if (!local && DATABASE_ID === "11111111-1111-4111-8111-111111111111") {
  console.error("Put the ID of your D1 database in database.config.ts first.");
  process.exit(1);
}

const { status } = spawnSync(
  "npx",
  ["cf", "d1", "migrations", "apply", DATABASE_ID, ...process.argv.slice(2)],
  { stdio: "inherit", shell: process.platform === "win32" },
);
process.exit(status ?? 1);
