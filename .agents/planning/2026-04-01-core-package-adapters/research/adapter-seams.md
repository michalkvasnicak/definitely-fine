# Adapter Seams Research

## Objective

Identify the smallest full-lifecycle adapter design that can replace the current hardcoded filesystem management while preserving current behavior by default.

## Recommended Direction

Introduce a documented scenario storage adapter abstraction used by both `createScenario()` and `createRuntime()`.

The initial design should:

- preserve the current default behavior
- preserve the current runtime API shape
- allow custom adapters through runtime options
- expose the adapter contract publicly
- ship a built-in file adapter that stores JSON under `node_modules/.cache/definitely-fine/scenarios`

## Best Refactor Seam

The best seam is to replace direct persistence calls with a shared adapter boundary.

Likely boundaries to encapsulate:

- save serialized scenario
- load serialized scenario by id
- delete serialized scenario by id
- expose a stable human-readable storage locator for diagnostics when useful

Relevant code:

- `packages/definitely-fine/src/index.ts:130-139`
- `packages/definitely-fine/src/index.ts:319-329`
- `packages/definitely-fine/src/runtime-loader.ts:126-160`
- `packages/definitely-fine/src/runtime-loader.ts:216-247`

```mermaid
flowchart LR
  A[createScenario] --> B[Scenario Adapter]
  C[createRuntime] --> D[Runtime Loader]
  D --> B
  B --> E[Built-in file adapter]
  B --> F[Custom adapter]
```

## Why The Adapter Must Be Full Lifecycle

The existing code does not isolate loading only. Save and delete are also hardcoded in `createScenario()`.

Because the user requirement is to replace the current hardcoded file-system management entirely, the adapter contract must cover:

- create/update persistence for `save()`
- scenario lookup for runtime loading
- deletion for `dispose()`

## Runtime Option Integration

The user requirement is that developers override the default scenario loader through runtime options.

This implies the design should treat the adapter as an optional runtime option and keep the default adapter implicit.

Open design consequence:

- `createScenario()` also needs to save and delete through the same storage contract.
- Since the public API should remain unchanged, the cleanest design is likely to allow `createScenario()` to derive the same default adapter automatically while also accepting an advanced override in options if needed.

This is an area where the design should be explicit so runtime and scenario-builder persistence cannot diverge.

## Default File Adapter

The default adapter should standardize a single inferred path:

`node_modules/.cache/definitely-fine/scenarios`

Expected behavior:

- resolve path from the installed package location
- create the directory when saving
- store the same JSON shape already used today
- fail fast with a clear error if the path cannot be inferred or written

```mermaid
flowchart TD
  A[Resolve installed package location] --> B[Find containing node_modules]
  B --> C[Build node_modules/.cache/definitely-fine/scenarios]
  C --> D{path usable}
  D -- yes --> E[use built-in file adapter]
  D -- no --> F[throw clear configuration error]
```

## Testing Implications

The refactor should preserve existing behavior while adding adapter-specific coverage.

Recommended testing focus:

- existing file-backed persistence behavior still passes with the default adapter
- runtime cache behavior still works for `cache-forever` and TTL
- a custom adapter can drive runtime interception without touching the filesystem
- a custom adapter can support `save()` and `dispose()` through the same serialized-scenario contract
- public type tests prove that adapter usage is documented and easy to implement

## Risks And Edge Cases

- Sync runtime loading means custom adapters should support synchronous reads in the initial design.
- Static `scenarioId` optimization must continue to return original implementations when there is no matching rule.
- Missing scenarios should still be cacheable as `undefined`.
- Validation should continue to ensure the requested id matches the loaded serialized scenario id.

## Alternative Approaches Considered

### Keep The Current Directory-Centric API Only

Rejected because it does not provide a documented adapter extension surface.

### Add Async Adapters Immediately

Rejected for the initial refactor because current runtime wrappers depend on synchronous loading and the user asked for a simple design.

### Move Everything To A New Runtime Factory API

Rejected because it would likely violate the requirement to keep the public API stable.

## Sources

- Local source: `packages/definitely-fine/src/index.ts`
- Local source: `packages/definitely-fine/src/runtime-loader.ts`
- Local source: `packages/definitely-fine/src/runtime-wrappers.ts`
- Local tests: `packages/definitely-fine/src/__tests__/scenario-save.test.ts`
- Local tests: `packages/definitely-fine/src/__tests__/package-surface.test.ts`
- Local tests: `packages/definitely-fine/src/__tests__/index.test.ts`
- Exploration subagent report from this planning session
