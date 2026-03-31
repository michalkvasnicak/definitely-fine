import eslintComments from "@eslint-community/eslint-plugin-eslint-comments";
import js from "@eslint/js";
import { defineConfig } from "eslint/config";
import globals from "globals";
import prettierPlugin from "eslint-plugin-prettier";
import tseslint from "typescript-eslint";

const UNUSED_VARS_RULE = [
  "error",
  {
    argsIgnorePattern: "^_",
    caughtErrorsIgnorePattern: "^_",
    destructuredArrayIgnorePattern: "^_",
    varsIgnorePattern: "^_",
  },
];

const SHARED_RESTRICTED_SYNTAX_RULE = [
  "error",
  {
    selector:
      "UnaryExpression[operator='void'][argument.type='Identifier'][argument.name=/^_/]",
    message:
      "Do not use `void _unused;`. Prefix unused bindings with `_` and leave them unused.",
  },
];

const TYPESCRIPT_RESTRICTED_SYNTAX_RULE = [
  ...SHARED_RESTRICTED_SYNTAX_RULE,
  {
    selector: "TSAsExpression",
    message:
      "Do not use `as SomeType` assertions. Refactor to a type guard or add a documented eslint-disable when unavoidable.",
  },
  {
    selector:
      ":matches(Program > VariableDeclaration > VariableDeclarator, ExportNamedDeclaration > VariableDeclaration > VariableDeclarator)[init.type='ArrowFunctionExpression']",
    message:
      "Prefer named function declarations over top-level arrow functions unless a top-level arrow is necessary.",
  },
];

export default defineConfig(
  {
    ignores: [
      "coverage/**",
      "**/dist/**",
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
      "no-unused-vars": "off",
      "@typescript-eslint/no-unused-vars": UNUSED_VARS_RULE,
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
      "no-restricted-syntax": SHARED_RESTRICTED_SYNTAX_RULE,
      "max-lines": [
        "error",
        {
          max: 500,
          skipBlankLines: true,
          skipComments: true,
        },
      ],
      "max-params": ["error", 3],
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
      "no-restricted-syntax": TYPESCRIPT_RESTRICTED_SYNTAX_RULE,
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
  {
    files: ["**/types.ts"],
    rules: {
      "max-lines": "off",
    },
  },
);
