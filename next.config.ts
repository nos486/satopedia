import type { NextConfig } from "next";
import { PHASE_PRODUCTION_BUILD } from "next/constants";
import createNextIntlPlugin from "next-intl/plugin";
import { assertMessagesComplete } from "./src/i18n/check-messages";

const withNextIntl = createNextIntlPlugin("./src/i18n/request.ts");

const nextConfig: NextConfig = {
  poweredByHeader: false,
  experimental: { serverActions: { bodySizeLimit: "12mb" } },
  async headers() {
    const noindex = [{ key: "X-Robots-Tag", value: "noindex, nofollow" }];
    return [
      { source: "/admin/:path*", headers: [...noindex, { key: "X-Frame-Options", value: "DENY" }] },
      { source: "/api/admin/:path*", headers: noindex },
    ];
  },
};

export default function config(phase: string): NextConfig {
  // Checked here, not in an npm script, so that no way of building skips it.
  if (phase === PHASE_PRODUCTION_BUILD) assertMessagesComplete();
  return withNextIntl(nextConfig);
}
