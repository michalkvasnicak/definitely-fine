import eslintComments from "@eslint-community/eslint-plugin-eslint-comments";
import js from "@eslint/js";
import { defineConfig } from "eslint/config";
import globals from "globals";
import jsdoc from "eslint-plugin-jsdoc";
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
      jsdoc,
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
    settings: {
      jsdoc: {
        mode: "typescript",
      },
    },
    rules: {
      "no-restricted-syntax": TYPESCRIPT_RESTRICTED_SYNTAX_RULE,
      "@typescript-eslint/consistent-type-assertions": [
        "error",
        {
          assertionStyle: "never",
        },
      ],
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
    files: ["packages/*/src/index.{ts,mts,cts}"],
    rules: {
      "jsdoc/require-jsdoc": [
        "error",
        {
          publicOnly: {
            ancestorsOnly: true,
            cjs: false,
            esm: true,
            window: false,
          },
        },
      ],
      "jsdoc/require-description": [
        "error",
        {
          contexts: [
            "ExportNamedDeclaration > FunctionDeclaration",
            "ExportDefaultDeclaration > FunctionDeclaration",
          ],
        },
      ],
      "jsdoc/check-access": "error",
      "jsdoc/no-restricted-syntax": [
        "error",
        {
          contexts: [
            {
              comment: "JsdocBlock:not(*:has(JsdocTag[tag=/public|internal/]))",
              context:
                "FunctionDeclaration[parent.type=/ExportNamedDeclaration|ExportDefaultDeclaration/]",
              message:
                "Exported entrypoint API docs must include exactly one of @public or @internal.",
            },
            {
              comment:
                "JsdocBlock:has(JsdocTag[tag=public]):has(JsdocTag[tag=internal])",
              context:
                "FunctionDeclaration[parent.type=/ExportNamedDeclaration|ExportDefaultDeclaration/]",
              message:
                "Exported entrypoint API docs must include exactly one of @public or @internal.",
            },
            {
              comment: "JsdocBlock:has(JsdocTag[tag=/^(param|arg|argument)$/])",
              context:
                "FunctionDeclaration[parent.type=/ExportNamedDeclaration|ExportDefaultDeclaration/]",
              message:
                "Exported entrypoint API docs must not use @param-style tags.",
            },
          ],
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
