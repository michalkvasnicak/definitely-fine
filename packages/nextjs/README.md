# @definitely-fine/nextjs

`@definitely-fine/nextjs` connects `definitely-fine` scenario context to Next.js request handling.

It reads a scenario id from a request header and runs route handlers or server actions inside that active scenario context.

## Installation

```bash
pnpm add definitely-fine @definitely-fine/nextjs
```

## What This Package Does

This package does not replace the core runtime. You still create your scenarios and wrapped runtime with `definitely-fine`.

Its job is narrower:

- define the scenario header name constant
- read that header from `Request` or `Headers`
- run a route handler or server action inside `runWithRuntimeScenarioContext()`

## Route Handlers

Use `withDefinitelyFineScenario()` to wrap a route handler.

```ts
import { withDefinitelyFineScenario } from "@definitely-fine/nextjs";
import { incrementApiCounter } from "../lib/demo-runtime";

async function postCounterResponse(_request: Request): Promise<Response> {
  return Response.json(incrementApiCounter());
}

export const POST = withDefinitelyFineScenario(postCounterResponse);
```

If the request does not include the scenario header, the handler runs normally.

## Server Actions

Use `withDefinitelyFineServerAction()` to wrap a server action.

```ts
"use server";

import { withDefinitelyFineServerAction } from "@definitely-fine/nextjs";

import {
  incrementActionCounter,
  type CounterResult,
} from "../lib/demo-runtime";

export const incrementCounterAction = withDefinitelyFineServerAction(
  async function incrementCounterActionImplementation(
    _previousState: CounterResult,
  ): Promise<CounterResult> {
    return incrementActionCounter();
  },
);
```

## Header Name

The default exported header constant is `DEFINITELY_FINE_SCENARIO_HEADER`.

```ts
import { DEFINITELY_FINE_SCENARIO_HEADER } from "@definitely-fine/nextjs";

const headers = {
  [DEFINITELY_FINE_SCENARIO_HEADER]: "scenario-id",
};
```

## Typical Setup

1. Create and save a scenario with `definitely-fine`.
2. Wrap the relevant Next.js route handlers or server actions with this package.
3. Send the scenario id in the request header.
4. Let your core runtime wrappers decide which calls are intercepted.

## With Playwright

This package pairs naturally with [`@definitely-fine/playwright`](../playwright/README.md), which can create browser contexts that already include the scenario header.
