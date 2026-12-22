import js from "@eslint/js";
import ts from "typescript-eslint";
export default [
  { ignores: ["**/dist/**"] },
  js.configs.recommended,
  ...ts.configs.recommended.map((config) => ({
    ...config,
    files: ["packages/*/src/**/*.ts"],
  })),
  {
    files: ["packages/*/src/**/*.ts"],
    rules: {
      "no-restricted-imports": [
        "error",
        { patterns: ["@platform/*/*", "@platform/core", "node:*"] },
      ],
    },
  },
  {
    files: ["tests/**/*.mjs", "scripts/*.mjs"],
    languageOptions: { globals: { URL: "readonly", process: "readonly" } },
  },
];
