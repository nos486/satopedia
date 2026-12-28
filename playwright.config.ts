import { defineConfig } from "@playwright/test";

const port = Number(process.env.PORT ?? 3000);

// Runs against the production build: run `npm run build` first.
export default defineConfig({
  testDir: "tests/e2e",
  use: { baseURL: `http://localhost:${port}` },
  webServer: {
    command: "npm start",
    port,
    env: { PORT: String(port) },
    reuseExistingServer: !process.env.CI,
  },
});
