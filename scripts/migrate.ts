import { spawnSync } from "node:child_process";
import { DATABASE_ID } from "../database.config.ts";

// `npm run db:migrate` changes the live database; `npm run db:migrate:local` the one on this computer.
const { status } = spawnSync(
  "npx",
  ["cf", "d1", "migrations", "apply", DATABASE_ID, ...process.argv.slice(2)],
  { stdio: "inherit", shell: process.platform === "win32" },
);
process.exit(status ?? 1);
