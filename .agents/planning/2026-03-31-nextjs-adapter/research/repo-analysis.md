# Repo Analysis

## Current Package Layout

- The monorepo already contains `packages/definitely-fine` and a scaffolded `packages/nextjs` package.
- `packages/nextjs` is currently empty apart from standard package metadata and TypeScript config.
- Package builds use `tsdown`, local typechecking uses `tsc --project tsconfig.json`, and tests live next to source in `src/__tests__`.

## Relevant Core Package Findings

- The core package already exposes `createScenario()` and `createRuntime()`.
- `createRuntime()` requires a `scenarioId: string`, but core does not define how that value is transported into an app.
- Scenario identifiers are treated as opaque strings throughout the runtime and persistence code.
- This means the Next.js adapter can define a header convention without changing the persisted scenario format or the runtime API.

## Existing Surface Constraints

- The repo prefers small packages with a single `src/index.ts` entrypoint.
- Public APIs should include TSDoc with example usage.
- Package surface tests should verify both runtime exports and type exports.
- Type tests use Vitest `assertType()` in normal `*.test.ts` files.

## Likely Adapter Responsibilities

1. Export a canonical request header name for the scenario id.
2. Provide a helper that reads the scenario id from a `Request` or `NextRequest`-compatible header bag.
3. Provide a wrapper around route handlers that extracts the scenario id from request headers.
4. Provide a helper for App Router page/server-component code that reads the scenario id from `next/headers`.

## Proposed Boundary

- Keep the adapter focused on extraction and transport conventions.
- Do not embed runtime creation or filesystem concerns in the adapter unless requirements expand.
- Let application code decide what to do with the extracted scenario id after the adapter reads it.

## Component Relationship

```mermaid
flowchart LR
  Client[Client or test harness] -->|scenario header| NextRoute[Next.js route or page]
  NextRoute --> NextAdapter[@definitely-fine/nextjs]
  NextAdapter --> ScenarioId[scenarioId string or undefined]
  ScenarioId --> Core[definitely-fine core runtime]
```

## Source References

- `packages/definitely-fine/src/index.ts`
- `packages/definitely-fine/src/runtime-loader.ts`
- `packages/definitely-fine/src/runtime-wrappers.ts`
- `packages/definitely-fine/src/__tests__/package-surface.test.ts`
- `packages/nextjs/package.json`
- `packages/nextjs/src/index.ts`
