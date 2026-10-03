import { defineConfig, globalIgnores } from "eslint/config";
import js from "@eslint/js";
import tseslint from "typescript-eslint";

export default defineConfig([
  { files: ["**/*.{ts,tsx}"], extends: [js.configs.recommended, tseslint.configs.recommended] },
  { files: ["**/*.mjs"], extends: [js.configs.recommended], languageOptions: { globals: { URL: "readonly" } } },
  globalIgnores([".next/**", "out/**", "next-env.d.ts"]),
]);
