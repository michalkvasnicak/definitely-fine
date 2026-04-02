import { fileURLToPath } from "node:url";

import { defineConfig } from "vitest/config";

export default defineConfig({
  resolve: {
    alias: {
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
          name: "unit",
          include: ["packages/*/src/__tests__/**/*.test.ts"],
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
