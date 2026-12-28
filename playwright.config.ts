import { defineConfig } from "@playwright/test";

const port = 3100;
const state = ".cloudflare/e2e-state";

// Runs against the production build in the local Workers runtime, with an empty database.
// Run `npm run build` first.
export default defineConfig({
  testDir: "tests/e2e",
  workers: 1,
  use: { baseURL: `http://localhost:${port}` },
  webServer: {
    command: [
      `node -e "fs.rmSync('${state}', { recursive: true, force: true })"`,
      `npm run db:migrate:local -- --persist-to ${state}`,
      `npx vite preview --port ${port} --strictPort`,
    ].join(" && "),
    port,
    env: { LOCAL_STATE_PATH: state },
    reuseExistingServer: false,
    timeout: 120_000,
  },
});
