import { fileURLToPath } from "node:url";

import { defineConfig } from "vitest/config";

export default defineConfig({
  resolve: {
    alias: {
      "@definitely-fine/hono": fileURLToPath(
        new URL("./packages/hono/src/index.ts", import.meta.url),
      ),
      "@definitely-fine/playwright": fileURLToPath(
        new URL("./packages/playwright/src/index.ts", import.meta.url),
      ),
      "definitely-fine": fileURLToPath(
        new URL("./packages/definitely-fine/src/index.ts", import.meta.url),
      ),
    },
  },
  test: {
    projects: [
      {
        extends: true,
        test: {
          name: "definitely-fine",
          include: ["packages/definitely-fine/src/__tests__/**/*.test.ts"],
        },
      },
      {
        extends: true,
        test: {
          name: "hono",
          include: ["packages/hono/src/__tests__/**/*.test.ts"],
        },
      },
      {
        extends: true,
        test: {
          name: "nextjs",
          include: ["packages/nextjs/src/__tests__/**/*.test.ts"],
        },
      },
      {
        extends: true,
        test: {
          name: "playwright",
          include: ["packages/playwright/src/__tests__/**/*.test.ts"],
        },
      },
      {
        extends: true,
        test: {
          name: "eslint",
          include: ["eslint-rules.test.ts"],
        },
      },
    ],
  },
});
