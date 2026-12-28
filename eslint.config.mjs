import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";

export default defineConfig([
  ...nextVitals,
  ...nextTs,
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
  globalIgnores([".next/**", "next-env.d.ts", "test-results/**", "playwright-report/**"]),
]);
