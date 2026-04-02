# definitely-fine

`definitely-fine` is a scenario-driven runtime interception toolkit for application, integration, and end-to-end tests.

It lets you save a typed scenario as JSON, activate that scenario for a request or test run, and have selected functions or service methods return mocked values or throw expected errors without rewriting your app around a test-only transport layer.

## Packages

| Package                                                          | Purpose                                                                                      |
| ---------------------------------------------------------------- | -------------------------------------------------------------------------------------------- |
| [`definitely-fine`](./packages/definitely-fine/README.md)        | Core runtime, scenario builder, and persisted JSON storage for scenario-driven interception  |
| [`@definitely-fine/hono`](./packages/hono/README.md)             | Hono middleware and handler helpers that activate scenarios from request headers             |
| [`@definitely-fine/nextjs`](./packages/nextjs/README.md)         | Next.js route handler and server action helpers that activate scenarios from request headers |
| [`@definitely-fine/playwright`](./packages/playwright/README.md) | Playwright helpers for creating scenario-aware browser contexts and pages                    |

## Important

> [!IMPORTANT]
> Disable interception in production unless you explicitly want scenario-driven behavior there.
>
> The core runtime supports `createRuntime({ enabled: false })`, which makes wrapped functions and services fall through to the original implementation even if a scenario id is present.
> Framework adapters such as `@definitely-fine/nextjs` and `@definitely-fine/hono` still read the scenario header, so production apps should normally disable the core runtime and may also choose to skip installing those wrappers or middleware entirely.

```ts
import { createRuntime } from "definitely-fine";

const runtime = createRuntime({
  enabled: process.env.NODE_ENV !== "production",
});
```

## How It Works

1. Define a contract for the functions and services you want to intercept.
2. Create a scenario and describe which calls should return custom values or throw.
3. Save that scenario as JSON.
4. Wrap your real app code with a runtime created from the same contract.
5. Activate the scenario by running inside a scenario context or by sending the scenario id in a request header.

When no active scenario is present, wrapped code falls through to the real implementation.

```mermaid
flowchart LR
  subgraph T[Test or setup process]
    T1[createScenario]
    T2[save scenario]
    T3[scenario id]
  end

  subgraph S[Shared scenario storage]
    S1[(persisted scenario JSON)]
  end

  subgraph A[Application process]
    A1[framework adapter]
    A2[runWithRuntimeScenarioContext]
    A3[createRuntime wrappers]
    A4[real app service or function]
    A5[scenario-driven return or throw]
  end

  T1 --> T2
  T2 --> S1
  T2 --> T3
  T3 -- header or direct context --> A1
  A1 --> A2
  A2 --> A3
  A3 -- load active scenario --> S1
  A3 --> A4
  A3 --> A5
```

## End-To-End Flow

```ts
import {
  createRuntime,
  createScenario,
  getRuntimeScenarioId,
  runWithRuntimeScenarioContext,
} from "definitely-fine";

type DemoContract = {
  services: {
    payments: {
      authorize(input: { amount: number }): Promise<{ ok: true }>;
    };
  };
  functions: {
    generateId(prefix: string): string;
  };
  errors: Record<string, never>;
};

const scenario = createScenario<DemoContract>();

scenario.fn("generateId").onCall(1).returns("generated-1");
await scenario.save();

const runtime = createRuntime<DemoContract>();

const generateId = runtime.wrapSyncFunction("generateId", (prefix) => {
  const scenarioId = getRuntimeScenarioId();

  return `${prefix}-${scenarioId ?? "live"}`;
});

const value = runWithRuntimeScenarioContext({ scenarioId: scenario.id }, () => {
  return generateId("user");
});

console.log(value);
// "generated-1"
```

## Storage

The built-in JSON adapter can infer its default storage directory automatically. When inference succeeds, scenarios are stored under `node_modules/.cache/definitely-fine/scenarios`.

That means the default path is now just:

```ts
import { createRuntime, createScenario } from "definitely-fine";

const scenario = createScenario();
const runtime = createRuntime();
```

You can still override that location explicitly when needed:

```ts
import { createRuntime, createScenario } from "definitely-fine";

const scenario = createScenario({
  directory: ".definitely-fine",
});

const runtime = createRuntime({
  directory: ".definitely-fine",
});
```

If you need a different persistence mechanism entirely, pass a custom storage adapter instead.

```ts
import {
  JsonScenarioStorageAdapter,
  createRuntime,
  createScenario,
} from "definitely-fine";

const adapter = new JsonScenarioStorageAdapter({});

const scenario = createScenario({ adapter });
const runtime = createRuntime({ adapter });
```

## Usage By Package

- Core package docs: [`packages/definitely-fine/README.md`](./packages/definitely-fine/README.md)
- Hono integration docs: [`packages/hono/README.md`](./packages/hono/README.md)
- Next.js integration docs: [`packages/nextjs/README.md`](./packages/nextjs/README.md)
- Playwright integration docs: [`packages/playwright/README.md`](./packages/playwright/README.md)

## Example App

The repo includes a small Next.js example in `examples/nextjs` that shows the full flow:

- a runtime wrapping real service code
- a route handler and server action that read the active scenario id
- a Playwright test that creates a scenario and opens a browser context with the correct header

```mermaid
flowchart LR
  subgraph P[Playwright worker process]
    P1[create and save scenario]
    P2[create browser context with scenario header]
  end

  subgraph B[Browser process]
    B1[request with scenario header]
  end

  subgraph S[App server process]
    S1["@definitely-fine/nextjs or @definitely-fine/hono"]
    S2[runWithRuntimeScenarioContext]
    S3[definitely-fine runtime]
    S4[wrapped service or function]
  end

  subgraph D[Shared scenario storage]
    D1[(persisted scenario JSON)]
  end

  P1 --> D1
  P1 --> P2
  P2 --> B1
  B1 --> S1
  S1 --> S2
  S2 --> S3
  S3 --> S4
  S3 -- load active scenario --> D1
```

## Workspace Commands

```bash
pnpm build
pnpm lint
pnpm lint:deps
pnpm typecheck
pnpm test
pnpm --filter nextjs-example dev
pnpm test:examples:e2e
```
