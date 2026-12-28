import type { NextConfig } from "next";
import { PHASE_PRODUCTION_BUILD } from "next/constants";
import createNextIntlPlugin from "next-intl/plugin";
import { assertMessagesComplete } from "./src/i18n/check-messages";

const withNextIntl = createNextIntlPlugin("./src/i18n/request.ts");

const nextConfig: NextConfig = {
  output: "standalone",
  poweredByHeader: false,
};

export default function config(phase: string): NextConfig {
  // Checked here, not in an npm script, so that no way of building skips it.
  if (phase === PHASE_PRODUCTION_BUILD) assertMessagesComplete();
  return withNextIntl(nextConfig);
}
