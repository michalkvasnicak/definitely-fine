# Detailed Design: Core Package Scenario Adapters

## Overview

This design refactors the `definitely-fine` core package so scenario persistence and loading are handled through a documented adapter abstraction rather than hardcoded filesystem logic.

The goal is to preserve current default behavior while allowing developers to provide their own scenario storage implementation. The built-in default remains JSON file storage, but the package will infer a standardized default storage directory automatically from the installed package location:

`node_modules/.cache/definitely-fine/scenarios`

The design keeps the main package API stable. Existing usage continues to work with the default adapter. Developers who need a different storage strategy can provide a custom adapter through runtime options, and the package will publicly export the adapter types plus the built-in file adapter factory.

## Detailed Requirements

### Functional Requirements

- The package public API must remain stable for existing users.
- Scenario persistence must no longer be hardcoded directly to filesystem operations in the runtime and scenario builder internals.
- The adapter abstraction must support the full scenario lifecycle:
  - save a serialized scenario
  - load a serialized scenario by id
  - delete a serialized scenario by id
- The default adapter must remain file-backed and JSON-based.
- The default adapter must use a standardized inferred storage directory:
  - `node_modules/.cache/definitely-fine/scenarios`
- Developers must be able to override the default scenario loader through runtime options.
- Custom adapters must be a documented public extension surface.
- The built-in file adapter must also be publicly exported.

### Behavioral Requirements

- Current behavior must be preserved with the default adapter.
- Runtime loading must continue to support current cache semantics:
  - `cache-forever`
  - TTL cache reload
  - caching of missing scenarios as `undefined`
- Static `scenarioId` behavior must remain unchanged, including the optimization that returns original implementations when no matching rule exists.
- Persisted scenario validation must continue to ensure the requested scenario id matches the loaded serialized scenario id.
- The solution should stay simple and should not expand scope into async-first runtime loading.

### Error Handling Requirements

- The built-in file adapter must fail fast with a clear error if the default storage path cannot be inferred.
- The built-in file adapter must fail fast with a clear error if the inferred directory cannot be created or written.
- Invalid persisted scenario data must still surface clear serialization/configuration errors.

### Success Criteria

- Current behavior is preserved with the default adapter.
- Custom adapters are straightforward to implement.
- Tests prove both the default-adapter flow and custom-adapter flow.

## Architecture Overview

The package will introduce a shared scenario adapter boundary used by both scenario creation and runtime loading.

The runtime will continue to own cache behavior and wrapper behavior. The adapter is only responsible for persistence operations and storage-specific details.

```mermaid
flowchart TD
  A[createScenario] --> B[Resolve scenario adapter]
  C[createRuntime] --> D[Resolve runtime adapter]
  D --> E[Runtime scenario loader and cache]
  B --> F[Scenario Adapter Contract]
  E --> F
  F --> G[Default inferred file adapter]
  F --> H[Custom adapter]
  E --> I[Runtime wrappers]
```

### Architectural Principles

- Keep adapter responsibilities narrow: persistence only.
- Keep runtime cache and rule matching logic outside the adapter.
- Preserve the existing serialized scenario contract so custom adapters do not need internal knowledge of wrapper behavior.
- Keep the first version synchronous on the read path because the runtime wrappers depend on synchronous loading today.

## Components And Interfaces

### 1. Scenario Adapter Contract

The core public extension point is a `ScenarioAdapter` interface exported from the package.

Proposed shape:

```ts
export type ScenarioAdapter = {
  saveScenario(scenario: SerializedScenario): Promise<void>;
  loadScenario(scenarioId: string): SerializedScenario | undefined;
  deleteScenario(scenarioId: string): Promise<void>;
  describeScenarioLocation?(scenarioId: string): string;
};
```

Design notes:

- `saveScenario` is async because the current file-backed save path is async.
- `deleteScenario` is async because the current delete path is async.
- `loadScenario` is synchronous because runtime wrappers need immediate access during sync and async wrapped invocations.
- `describeScenarioLocation` is optional and exists only to improve diagnostics for invalid persisted data.

### 2. Built-In File Adapter

The package will export a built-in file adapter factory, for example `createFileScenarioAdapter(options)`.

Its responsibilities:

- store scenarios as JSON files named `${scenarioId}.json`
- create the storage directory on save when necessary
- read and parse persisted scenarios synchronously
- delete the scenario file on dispose
- expose a stable location description for diagnostics

The built-in file adapter supports two modes:

- default inferred path mode
- explicit custom directory mode

Proposed options shape:

```ts
export type FileScenarioAdapterOptions = {
  directory?: string;
};
```

Behavior:

- if `directory` is provided, use it directly
- otherwise infer `node_modules/.cache/definitely-fine/scenarios` from the installed package location

### 3. Default Adapter Resolver

The package internals will centralize default adapter selection in one place.

Responsibilities:

- return the explicitly provided adapter when present
- otherwise create the default file adapter lazily
- keep the same default resolution logic for both `createScenario()` and `createRuntime()`

This prevents scenario-save behavior and runtime-load behavior from diverging.

### 4. Runtime Scenario Loader

`createRuntimeScenarioLoader()` remains responsible for:

- honoring `RuntimeCacheOptions`
- caching missing scenarios and loaded scenarios
- validating `SerializedScenario`
- validating persisted throw-factory rules against registered error factories

The loader changes from direct filesystem reads to calling the adapter `loadScenario()` method.

### 5. Scenario Builder Persistence

`createScenario()` remains responsible for:

- generating the scenario id
- building serialized rules
- creating the `SerializedScenario` payload

It changes from direct filesystem writes/deletes to calling the adapter `saveScenario()` and `deleteScenario()` methods.

### Component Relationship Diagram

```mermaid
flowchart LR
  A[ScenarioBuilder] --> B[Resolved ScenarioAdapter]
  C[Runtime] --> D[RuntimeScenarioLoader]
  D --> B
  D --> E[Cache Map]
  C --> F[Runtime Wrappers]
  F --> D
  B --> G[FileScenarioAdapter]
  B --> H[User Adapter]
```

## Data Models

### Serialized Scenario Model

The existing serialized scenario shape remains the storage contract for all adapters.

```ts
export type SerializedScenario = {
  id: string;
  version: 1;
  createdAt: string;
  rules: SerializedRule[];
};
```

No schema changes are proposed in this refactor.

### Option Model Changes

`ScenarioOptions` and `RuntimeOptions` stay defined in `index.ts` to preserve the current repository convention.

Proposed direction:

```ts
export type ScenarioOptions = {
  directory?: string;
  adapter?: ScenarioAdapter;
};

export type RuntimeOptions<TContract extends SutContract> = {
  enabled?: boolean;
  scenarioId?: string;
  directory?: string;
  adapter?: ScenarioAdapter;
  cache: RuntimeCacheOptions;
  errorFactories?: ErrorFactoryRegistry<TContract>;
};
```

Rationale:

- `directory` becomes optional because the default file adapter can infer it.
- `adapter` is added as the explicit extension point.
- Keeping `directory` allows existing users and explicit custom file-storage paths to continue working.
- Allowing `adapter` on `ScenarioOptions` is necessary even though the primary override point is runtime options, because `createScenario()` must save and delete through the same adapter abstraction.

### Data Flow

```mermaid
sequenceDiagram
  participant U as User Code
  participant S as createScenario
  participant A as ScenarioAdapter
  participant R as createRuntime
  participant L as RuntimeLoader
  participant W as Wrapped Function

  U->>S: createScenario(options)
  S->>A: saveScenario(serializedScenario)
  U->>R: createRuntime(options)
  R->>L: create loader(adapter, cache)
  U->>W: invoke wrapped function
  W->>L: load scenario by id
  L->>A: loadScenario(scenarioId)
  A-->>L: SerializedScenario | undefined
  L-->>W: matched scenario or fallthrough
```

## Error Handling

### Invalid Scenario Data

The runtime loader will preserve the current validation behavior:

- invalid JSON-like content from the file adapter becomes a serialization error
- structurally invalid scenario payloads become a serialization error
- mismatched scenario ids become a serialization error
- invalid throw-factory inputs become a serialization error when error factories are provided

For non-file adapters, the same validation rules still apply after `loadScenario()` returns a value.

### Default Path Inference Failures

The built-in file adapter should throw a clear configuration error when:

- it cannot determine the current package file location
- it cannot resolve a physical path suitable for inference
- it cannot find a containing `node_modules` directory
- it cannot create or write the inferred cache directory

Preferred diagnostic characteristics:

- say that the default cache path inference failed
- include the base module path used for inference when available
- suggest providing `directory` to the built-in file adapter or providing a custom adapter through options

### Adapter Contract Errors

The package will not attempt to mask implementation errors coming from custom adapters.

Behavior:

- adapter-thrown errors during save/delete/load should propagate
- validation remains the responsibility of the core runtime after `loadScenario()` returns a value

This keeps the adapter contract simple and predictable.

## Testing Strategy

### Existing Behavior Preservation

Keep and update current persistence tests so the default adapter still proves:

- save writes the expected JSON format
- dispose removes the persisted scenario
- missing scenarios fall through cleanly
- `cache-forever` reuses the first loaded scenario
- TTL reloads expired entries
- static `scenarioId` optimization remains intact

### New Adapter Coverage

Add tests for a custom in-memory adapter that prove:

- `createScenario()` can save through a custom adapter
- `createScenario().dispose()` deletes through a custom adapter
- `createRuntime()` can load through a custom adapter
- runtime cache behavior still works with adapter-backed loading
- the requested scenario id must match the returned serialized scenario id

### Public Surface Tests

Update type and package-surface tests to prove:

- `ScenarioAdapter` is exported publicly
- the built-in file adapter factory is exported publicly
- `RuntimeOptions` accepts an adapter
- `ScenarioOptions` accepts an adapter
- existing `directory`-based usage still typechecks

### TSDoc And Usage Examples

Update public TSDoc examples so generated docs show:

- default usage with no explicit directory when inference is acceptable
- explicit file adapter usage with a custom directory
- custom adapter usage for advanced integrations

## Appendices

### Technology Choices

#### Adapter Interface Over Direct Filesystem Calls

Pros:

- removes hardcoded persistence from core flow
- creates a documented extension surface
- keeps runtime matching logic independent of storage choice

Cons:

- adds one more public contract to maintain
- requires careful tests to preserve existing default behavior

#### Synchronous Load Contract

Pros:

- fits the current runtime wrapper architecture
- minimizes behavioral change
- keeps the initial refactor small

Cons:

- custom adapters cannot be async-only in v1
- future async storage backends may require a larger redesign

#### Built-In File Adapter With Inferred Default Cache Path

Pros:

- preserves file-backed behavior by default
- reduces setup for common Playwright-like usage
- gives tests and the system under test a shared path convention

Cons:

- path inference can fail in unusual execution environments
- module-path-based inference is more complex than an explicit directory

### Research Findings Summary

- Current persistence is split across `index.ts` and `runtime-loader.ts`.
- Runtime load is synchronous today and constrains the adapter design.
- Existing tests lock in cache behavior, file naming, and package surface details.
- Inferring the default directory from the installed module location is more robust than using cwd.
- pnpm-style installs require walking upward to a containing `node_modules` rather than assuming a flat path.

### Existing Solutions Analysis

Existing in-repo behavior already separates concerns enough to support a small refactor:

- scenario building is independent from storage format except at save/delete boundaries
- runtime wrapping is independent from storage format except at load boundaries
- cache and rule matching are already internal concerns that do not need to move into the adapter

This means the refactor can be localized around storage seams rather than redesigning the runtime.

### Alternative Approaches Considered

#### Keep Directory-Only Configuration

Rejected because it does not provide a documented custom adapter extension point.

#### Make The Adapter Async For All Operations

Rejected because sync runtime wrappers would require a deeper behavioral redesign.

#### Add A Separate New Runtime API For Adapters

Rejected because it would add avoidable surface area and risk breaking the stable API goal.

### Key Constraints And Limitations

- Runtime loading must stay synchronous in this iteration.
- `ScenarioOptions` and `RuntimeOptions` should remain defined in `index.ts`.
- Public value exports are constrained by current package-surface tests.
- Default-path inference must fail fast rather than silently falling back.
