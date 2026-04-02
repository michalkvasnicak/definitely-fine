import { fileURLToPath } from "node:url";

import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    alias: {
      "definitely-fine": fileURLToPath(
        new URL("./packages/definitely-fine/src/index.ts", import.meta.url),
      ),
    },
  },
});
