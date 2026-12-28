import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";

export default defineConfig([
  ...nextVitals,
  ...nextTs,
  {
    rules: { "@typescript-eslint/no-unused-vars": ["warn", { ignoreRestSiblings: true }] },
  },
  {
    files: ["src/**/*.tsx"],
    rules: {
      // Every visible string must come from messages/*.json.
      "react/jsx-no-literals": ["error", { noStrings: true, ignoreProps: true }],
      "no-restricted-syntax": [
        "error",
        {
          selector: "JSXAttribute[name.name=/^(aria-label|alt|title|placeholder)$/] > Literal[value=/./]",
          message: "Take this text from messages/*.json.",
        },
      ],
      // Links must keep the current locale, so they go through next-intl.
      "no-restricted-imports": [
        "error",
        { paths: [{ name: "next/link", message: "Use Link from @/i18n/navigation." }] },
      ],
    },
  },
  {
    // The admin panel is Persian only and has no locale in its addresses.
    files: ["src/app/admin/**", "src/admin/**"],
    rules: { "no-restricted-imports": "off" },
  },
  globalIgnores([".next/**", ".vinext/**", ".cloudflare/**", "dist/**", "next-env.d.ts", "test-results/**", "playwright-report/**"]),
]);
