import { Hono } from "hono";

import { definitelyFineScenarioMiddleware } from "@definitely-fine/hono";

import {
  incrementPrimaryCounter,
  incrementSecondaryCounter,
} from "./demo-runtime.ts";

function renderPage(): string {
  return `<!doctype html>
<html lang="en">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <title>Hono Counter Demo</title>
    <style>
      :root {
        color-scheme: light;
        font-family: Inter, ui-sans-serif, system-ui, sans-serif;
      }

      body {
        margin: 0;
        background: #f5f7fb;
        color: #111827;
      }

      main {
        box-sizing: border-box;
        display: grid;
        gap: 24px;
        margin: 0 auto;
        max-width: 720px;
        min-height: 100vh;
        padding: 32px 20px;
        align-content: center;
      }

      .card {
        background: #ffffff;
        border: 1px solid #dbe4f0;
        border-radius: 18px;
        box-shadow: 0 16px 40px rgba(15, 23, 42, 0.08);
        padding: 24px;
      }

      .count {
        font-size: 2rem;
        margin: 0 0 16px;
      }

      button {
        appearance: none;
        background: #1d4ed8;
        border: 0;
        border-radius: 999px;
        color: #ffffff;
        cursor: pointer;
        font: inherit;
        padding: 12px 18px;
      }

      button:disabled {
        cursor: progress;
        opacity: 0.7;
      }
    </style>
  </head>
  <body>
    <main>
      <section>
        <h1>Hono Counter Demo</h1>
        <p>Two Hono routes share the same definitely-fine runtime and can be overridden per Playwright scenario.</p>
      </section>

      <section class="card">
        <h2>Primary route counter</h2>
        <p id="primary-count" class="count">0</p>
        <button id="increment-primary" type="button">Increment with primary route</button>
      </section>

      <section class="card">
        <h2>Secondary route counter</h2>
        <p id="secondary-count" class="count">0</p>
        <button id="increment-secondary" type="button">Increment with secondary route</button>
      </section>
    </main>

    <script type="module">
      function isCounterResult(value) {
        return (
          typeof value === "object" &&
          value !== null &&
          "value" in value &&
          typeof value.value === "number" &&
          "activeScenarioId" in value &&
          (value.activeScenarioId === null || typeof value.activeScenarioId === "string")
        );
      }

      async function updateCounter(buttonId, countId, path) {
        const button = document.getElementById(buttonId);
        const count = document.getElementById(countId);

        if (!(button instanceof HTMLButtonElement) || count === null) {
          throw new Error("Counter controls are missing.");
        }

        button.disabled = true;

        try {
          const response = await fetch(path, { method: "POST" });
          const payload = await response.json();

          if (!response.ok || !isCounterResult(payload)) {
            throw new Error("Could not increment the counter.");
          }

          count.textContent = String(payload.value);
        } finally {
          button.disabled = false;
        }
      }

      document
        .getElementById("increment-primary")
        ?.addEventListener("click", () => {
          void updateCounter(
            "increment-primary",
            "primary-count",
            "/api/counter/primary",
          );
        });

      document
        .getElementById("increment-secondary")
        ?.addEventListener("click", () => {
          void updateCounter(
            "increment-secondary",
            "secondary-count",
            "/api/counter/secondary",
          );
        });
    </script>
  </body>
</html>`;
}

export function createApp(): Hono {
  const app = new Hono();

  app.use("*", definitelyFineScenarioMiddleware());
  app.get("/", (context) => {
    return context.html(renderPage());
  });
  app.post("/api/counter/primary", (context) => {
    return context.json(incrementPrimaryCounter());
  });
  app.post("/api/counter/secondary", (context) => {
    return context.json(incrementSecondaryCounter());
  });

  return app;
}
