# @definitely-fine/hono

`@definitely-fine/hono` connects `definitely-fine` scenario context to Hono request handling.

It reads a scenario id from a request header and runs Hono handlers or middleware inside that active scenario context.

## Installation

```bash
pnpm add definitely-fine @definitely-fine/hono hono
```

## What This Package Does

This package does not replace the core runtime. You still create your scenarios and wrapped runtime with `definitely-fine`.

Its job is narrower:

- define the scenario header name constant
- read that header from `Headers`, `Request`, or Hono `Context`
- run Hono handlers or middleware inside `runWithRuntimeScenarioContext()`

## App Middleware

Use `definitelyFineScenarioMiddleware()` when you want one app-level middleware instead of wrapping every route.

```ts
import { Hono } from "hono";
import { definitelyFineScenarioMiddleware } from "@definitely-fine/hono";

const app = new Hono();

app.use("*", definitelyFineScenarioMiddleware());
```

Downstream handlers then run inside the matching scenario automatically when the request includes the scenario header.

## Route Handlers

Use `withDefinitelyFineScenario()` when you want to scope scenario activation to a specific Hono handler.

```ts
import { Hono } from "hono";
import { withDefinitelyFineScenario } from "@definitely-fine/hono";

import { incrementCounter } from "../lib/demo-runtime";

const app = new Hono();

app.post(
  "/api/counter",
  withDefinitelyFineScenario((context) => {
    return context.json(incrementCounter());
  }),
);
```

If the request does not include the scenario header, the handler runs normally.

## Header Name

The exported header constant is `DEFINITELY_FINE_SCENARIO_HEADER`.

```ts
import { DEFINITELY_FINE_SCENARIO_HEADER } from "@definitely-fine/hono";

const headers = {
  [DEFINITELY_FINE_SCENARIO_HEADER]: "scenario-id",
};
```

## Typical Setup

1. Create and save a scenario with `definitely-fine`.
2. Add `definitelyFineScenarioMiddleware()` at app level, or wrap specific handlers with `withDefinitelyFineScenario()`.
3. Send the scenario id in the request header.
4. Let your core runtime wrappers decide which calls are intercepted.

## With Playwright

This package pairs naturally with [`@definitely-fine/playwright`](../playwright/README.md), which can create browser contexts that already include the scenario header.
