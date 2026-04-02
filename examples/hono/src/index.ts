import { serve } from "@hono/node-server";

import { createApp } from "./app.ts";

const port = Number.parseInt(process.env.PORT ?? "3007", 10);
const app = createApp();

serve({
  fetch: app.fetch,
  port,
});
