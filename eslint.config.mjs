import js from "@eslint/js";
import { defineConfig } from "eslint/config";
import globals from "globals";
import prettierPlugin from "eslint-plugin-prettier";
import tseslint from "typescript-eslint";

export default defineConfig(
  {
    ignores: [
      "coverage/**",
      "dist/**",
      "node_modules/**",
      ".changeset/**",
      ".husky/**",
      ".ralph/**",
    ],
  },
  js.configs.recommended,
  tseslint.configs.recommended,
  {
    files: ["**/*.{js,mjs,cjs,ts,mts,cts}"],
    languageOptions: {
      ecmaVersion: "latest",
      sourceType: "module",
      globals: {
        ...globals.node,
      },
    },
    plugins: {
      prettier: prettierPlugin,
    },
    rules: {
      "max-params": ["error", 2],
      "padding-line-between-statements": [
        "error",
        { blankLine: "always", prev: "*", next: "if" },
        { blankLine: "always", prev: "if", next: "*" },
        { blankLine: "always", prev: "*", next: ["do", "for", "while"] },
        { blankLine: "always", prev: ["do", "for", "while"], next: "*" },
        { blankLine: "always", prev: "*", next: "return" },
      ],
      "prettier/prettier": "error",
    },
  },
);
