## Question 1

Should the adapter support only App Router route handlers and App Router pages/server components, or should it also support legacy Pages Router API routes?

## Answer 1

Final decision: Support only App Router route handlers and App Router pages/server components.

Alternative considered: Supporting legacy Pages Router API routes, but that is out of scope for this adapter.

## Question 2

When the route-handler wrapper extracts a scenario id, how should it expose that value to the wrapped handler?

Suggested options:

- pass a third argument like `{ scenarioId }`
- replace or augment the request object
- only provide extraction helpers and no wrapper-level injection

## Answer 2

Final decision: The adapter should store the extracted scenario id in Node.js async storage for request-scoped access.

Implication: The route-handler wrapper should establish async-storage context before invoking the wrapped handler, and other adapter helpers can read the current scenario id from that context.

Alternative considered: Passing `{ scenarioId }` directly into the handler, but the chosen approach is request-scoped async storage.

## Question 3

Should this adapter explicitly target only the Node.js runtime, or do you want it to also work in Edge runtime contexts?

## Answer 3

Final decision: Target only the Node.js runtime.

Rationale: The adapter will be used locally during testing only, and it should rely on Node.js async storage rather than support Edge runtimes.

## Question 4

When the incoming request does not include the scenario header, what should the adapter return from its extraction helpers and async-storage accessor?

Suggested options:

- `undefined`
- `null`
- throw an error

## Answer 4

Final decision: Return `undefined` when the scenario header is absent.

Implication: Missing scenario context is a valid state and should not be treated as an error.

## Question 5

For App Router pages and server components, should the helper only read directly from `next/headers`, or should it first check async storage and then fall back to `next/headers`?

## Answer 5

Final decision: Defer App Router pages and server components for now and target only App Router route handlers.

Rationale: It is not clear what wrapped entrypoint would reliably establish async-storage context for pages and server components.

Implication: The first version of the adapter should focus on API-style route handlers only, using async storage inside the wrapper.

## Question 6

Should the adapter expose the canonical scenario header name as a public constant, and if so, are you happy with `x-definitely-fine-scenario-id` as the default name?

## Answer 6

Final decision: Yes. Expose the canonical header name publicly, using `x-definitely-fine-scenario-id`.

## Question 7

After the wrapper establishes async storage, should application code read the current scenario id through a dedicated adapter function such as `getCurrentScenarioId()`, or do you want a different accessor shape?

## Answer 7

Final decision: Core package behavior should read the scenario id from async storage automatically.

Implication: The overall design likely needs a small integration point in the core package so runtime code can resolve the active scenario id without every caller passing it manually.

## Question 8

When both a manually provided `scenarioId` and an async-storage scenario id are available, which one should win?

Suggested options:

- explicit `scenarioId` passed by the caller wins
- async-storage value wins
- treat it as an error

## Answer 8

Final decision: An explicit `scenarioId` provided by the caller always wins.

Implication: Async-storage lookup should behave as a fallback source rather than override explicit runtime configuration.

## Question 9

Do you want the core package API to keep `scenarioId` required and add a separate fallback mechanism internally, or should `scenarioId` become optional when async storage is available?

## Answer 9

Final decision: The integration should be invisible to developers.

Desired behavior: If a Next.js route handler is wrapped and the request includes the scenario-id header, the runtime should pick that scenario id up automatically without extra developer wiring at runtime call sites.

Implication: The core API may need to allow scenario resolution from an internal fallback source so callers do not have to pass `scenarioId` explicitly in the wrapped-request flow.

## Question 10

To avoid a dependency cycle, which integration shape do you prefer?

Suggested options:

- core exposes a small registration hook, and the Next.js adapter registers an async-storage-backed scenario-id resolver
- core owns a generic async-storage implementation directly, and the Next.js adapter only sets values into that shared store

## Answer 10

Final decision: Core owns the async-storage implementation directly.

Implication: The Next.js adapter should remain thin, responsible for extracting the scenario header and establishing core-owned request context around wrapped route handlers.
