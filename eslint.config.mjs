import eslintComments from "@eslint-community/eslint-plugin-eslint-comments";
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
      "@eslint-community/eslint-comments": eslintComments,
      prettier: prettierPlugin,
    },
    rules: {
      "@eslint-community/eslint-comments/require-description": [
        "error",
        {
          ignore: [
            "eslint",
            "eslint-enable",
            "eslint-env",
            "exported",
            "global",
            "globals",
          ],
        },
      ],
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
  {
    files: ["**/*.{ts,mts,cts}"],
    rules: {
      "@typescript-eslint/ban-ts-comment": [
        "error",
        {
          minimumDescriptionLength: 10,
          "ts-check": false,
          "ts-expect-error": "allow-with-description",
          "ts-ignore": true,
          "ts-nocheck": true,
        },
      ],
    },
  },
);
