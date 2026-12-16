import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";

const eslintConfig = defineConfig([
  ...nextVitals,
  ...nextTs,
  {
    rules: {
      // eslint-plugin-react-hooks 7.1 (with eslint-config-next 16.4) also flags
      // setState in functions an effect calls, so every "load on mount", "read
      // the saved draft" and "reset on sign-in" effect became an error. Those
      // are deliberate and cost one extra render at most; kept visible as a
      // warning so new effects still get a second look.
      "react-hooks/set-state-in-effect": "warn",
    },
  },
  {
    // These pages sign someone in or out (or create their shop) and then load
    // the next page in full, so middleware and server components see the new
    // session. A client-side navigation would carry the old one.
    files: ["src/app/register/page.tsx", "src/app/signup/page.tsx", "src/app/vendor/register/page.tsx"],
    rules: { "@next/next/no-location-assign-relative-destination": "off" },
  },
  // Override default ignores of eslint-config-next.
  globalIgnores([
    // Default ignores of eslint-config-next:
    ".next/**",
    "out/**",
    "build/**",
    "next-env.d.ts",
    // Separate checkouts and non-JS projects living inside the repo folder.
    ".claude/**",
    "voice-server/**",
  ]),
]);

export default eslintConfig;
