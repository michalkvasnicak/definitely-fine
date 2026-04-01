# Detailed Design

## Overview

This project implements the already scaffolded `@definitely-fine/nextjs` package so it integrates `definitely-fine` with Next.js App Router route handlers and server actions in local Node.js-based testing flows.

The adapter defines a canonical request header, `x-definitely-fine-scenario-id`, and provides a route-handler wrapper that extracts the header and establishes request-scoped scenario context.

To make the integration invisible to developers, the core `definitely-fine` package will also gain built-in async-storage support. Runtimes are expected to be created once and reused across requests, so scenario resolution must happen from core-owned async storage at wrapped-call time rather than only during runtime construction. If a caller does provide `scenarioId`, that explicit value always wins.

This first iteration deliberately excludes App Router pages/server components and legacy Pages Router APIs, but it does include wrapped server actions because they can establish the same request-scoped async-storage context as wrapped route handlers.

## Detailed Requirements

The solution must satisfy the following consolidated requirements:

1. Implement the already scaffolded package at `packages/nextjs`.
2. Support Next.js App Router route handlers in this iteration.
3. Support wrapped Next.js server actions in this iteration.
4. Do not support App Router pages/server components yet.
5. Do not support legacy Pages Router API routes.
6. Target only the Node.js runtime.
7. Assume the integration is used locally during testing.
8. Expose a canonical public header name: `x-definitely-fine-scenario-id`.
9. Treat a missing scenario header as a valid state and return `undefined`.
10. The Next.js adapter wrapper must extract the scenario id from request headers for route handlers.
11. The server-action wrapper must accept or derive a scenario id and establish request-scoped async storage before invoking the wrapped action.
12. The core package must own the async-storage implementation directly.
13. Core runtime behavior must automatically use the async-storage scenario id when no explicit `scenarioId` is provided.
14. An explicitly provided `scenarioId` must always take precedence.
15. Developers should not need to create a new runtime on each HTTP request.
16. The integration should be invisible to developers once a route handler or server action is wrapped.
17. The adapter should remain thin and focused on Next.js request integration, not on persistence or runtime construction.

## Architecture Overview

The design splits responsibilities cleanly between the core package and the Next.js adapter:

- `definitely-fine` owns request-scoped scenario context storage and runtime fallback resolution.
- `@definitely-fine/nextjs` owns the Next.js transport convention and wrappers for route handlers and server actions.

### High-Level Architecture

```mermaid
flowchart LR
  Client[Client or test harness] -->|x-definitely-fine-scenario-id| Route[Next.js route handler or server action call]
  Route --> Adapter[@definitely-fine/nextjs wrapper]
  Adapter --> CoreContext[definitely-fine async storage]
  CoreContext --> CoreRuntime[definitely-fine createRuntime]
  CoreRuntime --> ScenarioLoader[Persisted scenario loader]
```

### Runtime Resolution Flow

```mermaid
sequenceDiagram
  participant C as Client
  participant N as Next.js wrapper
  participant S as Core async storage
  participant R as createRuntime
  participant L as scenario loader

  C->>N: request with scenario header
  N->>N: extract scenario id
  N->>S: run handler within request context
  N->>R: application code uses a reused runtime instance
  R->>R: wrapped call uses explicit scenarioId if configured
  R->>S: otherwise read current scenario id
  R->>L: load persisted scenario for the active request if id exists
```

## Components and Interfaces

### 1. Core Scenario Context

Add a small internal core module responsible for storing and reading the active scenario id via `AsyncLocalStorage`.

Responsibilities:

- store `{ scenarioId?: string }` for the current async call chain
- expose an internal helper to run code within a scenario context
- expose an internal helper to read the current scenario id

Proposed internal API:

```ts
type RuntimeScenarioContext = {
  scenarioId?: string;
};

export function runWithRuntimeScenarioContext<T>(
  context: RuntimeScenarioContext,
  callback: () => T,
): T;

export function getRuntimeScenarioId(): string | undefined;
```

Notes:

- This module remains owned by the core package.
- The public surface can stay minimal; the adapter may import the helper directly from core if the project is comfortable exposing a small public helper, or core can expose a dedicated adapter-facing export path later.
- For this design, the preferred direction is a small public helper from core rather than a registration mechanism, because core owns the implementation directly.

### 2. Core Runtime Option Resolution

`createRuntime()` currently requires `scenarioId`, and its wrappers capture a single loader when the runtime is constructed. That model does not fit the intended developer experience because the runtime should be instantiated once and reused across many HTTP requests.

Recommended change:

- make `scenarioId` optional in `RuntimeOptions`
- resolve the effective scenario id lazily at wrapped-call time, not only at `createRuntime()` time
- keep explicit `options.scenarioId` as the highest-precedence source

Behavioral consequences:

- a single runtime instance can be reused safely across requests
- wrapped calls can use the request-scoped async-storage scenario id for the current request
- if no scenario id exists, runtime behaves as passthrough behavior for that call
- explicit `enabled: false` still disables runtime interception regardless of available scenario context

Recommended implementation direction:

1. create a runtime-level resolver function that returns the active scenario id for the current call:

```ts
function getEffectiveScenarioId(): string | undefined {
  return options.scenarioId ?? getRuntimeScenarioId();
}
```

2. change wrapped-function and wrapped-service flows so they resolve the active scenario id inside invocation paths, then load the corresponding scenario for that id

3. move scenario-loader caching so it is keyed by scenario id rather than bound permanently to one id at runtime-construction time

This keeps explicit configuration authoritative while allowing request-scoped fallback on a reused runtime instance.

### 2a. Core Loader And Wrapper Changes

To support reused runtimes, the core runtime internals need a slightly different shape.

Recommended internal change:

- replace the single `loadRuntimeScenario` closure that is bound to one `scenarioId`
- introduce a resolver that accepts a scenario id at call time, for example:

```ts
type RuntimeScenarioResolver = (
  scenarioId: string,
) => SerializedScenario | undefined;
```

The runtime then performs this sequence during each wrapped invocation:

1. resolve `effectiveScenarioId` from explicit options or async storage
2. if no id exists, skip interception and call the original implementation
3. if an id exists, load the persisted scenario for that id
4. match and apply rules for the current target

This preserves the existing runtime semantics while making scenario selection request-aware.

### 3. Next.js Header Constant

`@definitely-fine/nextjs` should export:

```ts
export const DEFINITELY_FINE_SCENARIO_HEADER = "x-definitely-fine-scenario-id";
```

Purpose:

- ensure apps and tests use a single stable header name
- avoid duplicated string literals in wrapper code and consumer tests

### 4. Header Extraction Helpers

The adapter should expose small extraction helpers for testability and reuse.

Proposed API:

```ts
export function getScenarioIdFromHeaders(headers: Headers): string | undefined;

export function getScenarioIdFromRequest(request: Request): string | undefined;
```

Behavior:

- read from the canonical header name
- return `undefined` when the header is missing
- return the raw string value otherwise

No additional parsing or validation is required in this iteration because scenario ids are opaque strings in core.

### 5. Route Handler Wrapper

The adapter should expose a wrapper for App Router route handlers.

Proposed API shape:

```ts
export function withDefinitelyFineScenario<TContext, TResponse>(
  handler: (request: Request, context: TContext) => TResponse,
): (request: Request, context: TContext) => TResponse;
```

Behavior:

1. receive the incoming request and context unchanged
2. extract `scenarioId` from `request.headers`
3. call the wrapped handler within core-owned async storage using that `scenarioId`
4. return the wrapped handler result unchanged

This design keeps the wrapper transport-focused and avoids mutating the request object.

Example usage:

```ts
import { withDefinitelyFineScenario } from "@definitely-fine/nextjs";

export const GET = withDefinitelyFineScenario(async function GET() {
  // A reused runtime instance can now pick up the active scenario automatically.
  return Response.json({ ok: true });
});
```

### 6. Server Action Wrapper

The adapter should also expose a wrapper for server actions.

Because server actions do not receive a `Request` object directly, the wrapper should read headers internally using the same Next.js request APIs available inside a server action, then establish the same core-owned async-storage context before execution.

Proposed API shape:

```ts
export function withDefinitelyFineServerAction<
  TArgs extends unknown[],
  TReturn,
>(
  action: (...args: TArgs) => TReturn,
): (...args: TArgs) => Promise<Awaited<TReturn>>;
```

Behavior:

1. receive the original server-action arguments unchanged
2. read the current request headers internally using `await headers()` from `next/headers`
3. extract `scenarioId` from the canonical header
4. run the wrapped action inside core-owned async storage using that `scenarioId`
5. return the action result unchanged

This keeps the server-action support invisible to callers while still matching how headers are normally read inside a server action.

Example usage:

```ts
import { withDefinitelyFineServerAction } from "@definitely-fine/nextjs";

export const submitOrder = withDefinitelyFineServerAction(
  async function submitOrder(formData: FormData) {
    return { ok: true };
  },
);
```

### 7. Package Surface Strategy

#### Core package

Public surface changes:

- `RuntimeOptions.scenarioId` becomes optional
- expose a small helper for running code in runtime scenario context if needed by the adapter

Potential public exports:

- `runWithRuntimeScenarioContext`
- optionally `getRuntimeScenarioId`

If minimizing public API expansion is preferred during implementation, a dedicated subpath export could be introduced later. For this design, a direct named export is acceptable because it is small, framework-agnostic, and useful for adapters.

#### Next.js package

Public exports:

- `DEFINITELY_FINE_SCENARIO_HEADER`
- `getScenarioIdFromHeaders`
- `getScenarioIdFromRequest`
- `withDefinitelyFineScenario`
- `withDefinitelyFineServerAction`

## Data Models

### Core Async Context

```ts
type RuntimeScenarioContext = {
  scenarioId?: string;
};
```

### Runtime Options

Adjusted conceptual model:

```ts
type RuntimeOptions<TContract extends SutContract> = {
  enabled?: boolean;
  scenarioId?: string;
  directory: string;
  cache: RuntimeCacheOptions;
  errorFactories?: ErrorFactoryRegistry<TContract>;
};
```

### Next.js Request Flow Data

```ts
type ExtractedScenarioId = string | undefined;
```

No new persisted scenario schema is required. Existing serialized scenario files remain unchanged.

## Error Handling

The adapter should stay permissive and low-friction.

### Missing Header

- return `undefined`
- do not throw
- establish async context with `scenarioId: undefined`

### Missing Server Action Scenario Id

- return `undefined` after reading the current request headers
- do not throw
- establish async context with `scenarioId: undefined`

### Invalid or Unexpected Header Values

- treat any non-null header value as an opaque string
- do not validate UUID shape or format in this iteration

### Core Runtime Without Any Scenario Id

- if neither explicit `scenarioId` nor async-storage context provides a value for a given call, runtime should behave as a non-intercepting passthrough
- do not throw configuration errors just because scenario context is absent

### Async Storage Availability

- this design explicitly targets the Node.js runtime only
- no Edge-runtime compatibility layer is required

### Scenario File Problems

Existing core behavior for missing persisted scenario files or invalid scenario serialization remains unchanged once a scenario id has been resolved.

## Testing Strategy

Testing should cover both core fallback behavior and the new Next.js adapter surface.

### Core Package Tests

1. Add a test that `createRuntime()` still uses an explicit `scenarioId` when provided.
2. Add a test that a reused runtime resolves `scenarioId` from async storage when explicit `scenarioId` is absent.
3. Add a test that explicit `scenarioId` wins over async-storage context for a reused runtime.
4. Add a test that the same runtime instance can serve multiple request contexts with different async-storage scenario ids.
5. Add a test that runtime remains passthrough when no scenario id exists for a given call.
6. Add package-surface/type tests for any newly exported core helper and updated `RuntimeOptions` typing.

### Next.js Package Tests

1. Verify `DEFINITELY_FINE_SCENARIO_HEADER` export.
2. Verify `getScenarioIdFromHeaders()` returns the expected value and `undefined` when absent.
3. Verify `getScenarioIdFromRequest()` mirrors header extraction behavior.
4. Verify `withDefinitelyFineScenario()` establishes async storage around a wrapped handler.
5. Verify `withDefinitelyFineServerAction()` establishes async storage around a wrapped action.
6. Verify a wrapped handler can call into core runtime code without explicitly passing `scenarioId` and still use the active scenario.
7. Verify a wrapped server action can call into core runtime code without explicitly passing `scenarioId` and still use the active scenario.
8. Add package-surface/type tests for the new package exports.

### Verification Commands

- `pnpm lint`
- `pnpm typecheck`
- `pnpm test`
- `pnpm build`

## Appendices

### Technology Choices

#### Node.js `AsyncLocalStorage`

Pros:

- native Node.js request-scoped context
- invisible integration for wrapped route handlers
- no need to thread `scenarioId` through application code

Cons:

- Node.js-only
- requires careful test coverage around async boundaries

Decision:

- use `AsyncLocalStorage` in core because the feature is explicitly Node.js-only and local-testing-focused

#### Thin Next.js Adapter

Pros:

- minimal framework-specific code
- clear separation between transport concerns and runtime concerns
- low risk of package coupling beyond the core context helper

Cons:

- requires a small export from core for context establishment

Decision:

- keep the adapter thin and let core own scenario context

### Research Findings

Key findings from research:

- core currently treats `scenarioId` as an opaque string and does not define transport
- `packages/nextjs` is already scaffolded and can define a focused package surface cleanly
- Next.js App Router route handlers can read headers directly from `request.headers`
- wrapped server actions can use the same core async-storage context model if the wrapper is given a way to resolve the scenario id
- App Router page/server-component support would require a different integration shape because there is no obvious wrapper entrypoint for establishing async storage

### Existing Solutions Analysis

- existing repo code already has stable runtime wrapping and scenario loading primitives, but they are currently oriented around a runtime configured with one scenario id
- no existing header convention or framework adapter exists yet
- the new design can therefore add framework integration without changing persisted scenario formats

### Alternative Approaches

#### Pass `scenarioId` as an extra handler argument

Pros:

- simple and explicit

Cons:

- not invisible to developers
- leaks transport wiring into app code

Rejected because the desired developer experience is automatic runtime pickup.

#### Let the adapter own async storage and register a resolver with core

Pros:

- keeps framework-specific context code out of core

Cons:

- introduces extra registration lifecycle
- more moving parts and higher risk of package-coupling complexity

Rejected because the chosen requirement is for core to own the implementation directly.

#### Support pages/server components immediately

Pros:

- broader framework coverage in one iteration

Cons:

- unclear async-storage entrypoint
- would force a second access model using `next/headers`

Deferred to keep the first version minimal and coherent.

### Key Constraints And Limitations

1. Node.js runtime only.
2. App Router route handlers and wrapped server actions only in the first iteration.
3. Missing scenario header or server-action scenario id must not throw.
4. Explicit `scenarioId` must always override request-scoped context.
5. Developers should not need one runtime instance per request.
6. Persisted scenario schema must remain unchanged.
