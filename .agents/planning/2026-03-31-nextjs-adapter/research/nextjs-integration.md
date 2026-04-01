# Next.js Integration Research

## Route Handlers

Next.js App Router route handlers receive a standard `Request`-compatible object, commonly typed as `Request` or `NextRequest`.

This makes header extraction straightforward:

- read from `request.headers.get(headerName)`
- keep the wrapper generic over the second `context` parameter
- avoid coupling to `NextRequest` when plain `Request` is enough

### Implication

The route wrapper should accept any handler shaped like:

```ts
(request: Request, context: TContext) => Response | Promise<Response>;
```

or a slightly looser variant that preserves the user handler's actual return type.

## App Router Pages and Server Components

Next.js documents `headers()` from `next/headers` as an async API that returns a read-only `Headers` object.

### Implication

- A page helper should likely be async.
- The helper can read directly from `await headers()`.
- Using that helper opts the consuming route into request-time dynamic behavior because `headers()` is request-scoped.

## Design Tradeoffs

### Canonical Header Name

Since the repo has no existing transport convention, the adapter should export one stable constant instead of expecting every app to choose its own name.

Recommended direction:

- use a library-specific header such as `x-definitely-fine-scenario-id`
- keep the constant public so callers and tests can set the same header explicitly

### Minimal API Shape

Smallest useful surface:

1. `DEFINITELY_FINE_SCENARIO_HEADER`
2. `getScenarioIdFromHeaders(headers: Headers): string | undefined`
3. `getScenarioIdFromRequest(request: Request): string | undefined`
4. `withScenarioId(handler)` for route handlers
5. `getScenarioIdFromNextHeaders(): Promise<string | undefined>` for app-router pages/server components

### Wrapper Contract

The wrapper should extract the scenario id and then pass it into the wrapped handler in an explicit way.

Likely options:

1. Add a third argument with adapter metadata
2. Replace the original request with an augmented object
3. Use a callback-style wrapper that injects `{ scenarioId }`

Current recommendation:

- prefer explicit metadata injection over request mutation
- preserve the original request and context values untouched
- keep the metadata shape small, for example `{ scenarioId?: string }`

This keeps the adapter transport-focused and avoids surprising runtime behavior.

## Data Flow

```mermaid
sequenceDiagram
  participant C as Client
  participant R as Next.js Route Handler
  participant A as nextjs adapter
  participant H as Request Headers

  C->>R: HTTP request with scenario header
  R->>A: wrapped handler invoked
  A->>H: read canonical header
  H-->>A: scenario id or null
  A-->>R: call user handler with extracted metadata
```

## Page Helper Flow

```mermaid
flowchart TD
  Page[App Router page or server component] --> NH[next/headers headers()]
  NH --> Adapter[getScenarioIdFromNextHeaders]
  Adapter --> Result[scenarioId string or undefined]
```

## External References

- Next.js `headers()` docs: https://nextjs.org/docs/app/api-reference/functions/headers
- Next.js route handler docs: https://nextjs.org/docs/app/api-reference/file-conventions/route
- Next.js `NextRequest` docs: https://nextjs.org/docs/app/api-reference/functions/next-request
