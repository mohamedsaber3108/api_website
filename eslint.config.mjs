import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";
import { a11yRules } from "./eslint.a11y.mjs";

const eslintConfig = defineConfig([
  ...nextVitals,
  ...nextTs,
  globalIgnores([
    "dist/**",
    ".vinext/**",
    ".wrangler/**",
    ".sites-runtime/**",
    "outputs/**",
    "work/**",
  ]),
  {
    // TE-08: accessibility rules on all site code.
    files: ["**/*.tsx"],
    rules: a11yRules,
  },
  {
    // A tablist handles arrow keys for the tab buttons inside it (roving focus); the buttons take focus, not the list.
    files: ["components/catalog-explorer.tsx", "components/dashboard.tsx", "components/discovery.tsx"],
    rules: { "jsx-a11y/interactive-supports-focus": "off" },
  },
  {
    // A catalog card click is a mouse shortcut; keyboard users open the model with the title button inside the card.
    files: ["components/catalog-explorer.tsx"],
    rules: { "jsx-a11y/click-events-have-key-events": "off", "jsx-a11y/no-noninteractive-element-interactions": "off" },
  },
  {
    files: ["components/ui/**/*.{ts,tsx}", "hooks/use-mobile.ts"],
    rules: {
      // These files are vendored verbatim from shadcn@4.17.0. Keep the
      // registry source intact while applying the stricter rules to Site code.
      "@typescript-eslint/no-unused-vars": "off",
      "react-hooks/purity": "off",
      "react-hooks/set-state-in-effect": "off",
      ...Object.fromEntries(Object.keys(a11yRules).map(r => [r, "off"])),
    },
  },
]);

export default eslintConfig;
