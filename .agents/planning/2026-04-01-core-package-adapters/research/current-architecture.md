# Current Architecture Research

## Scope

This research documents how `packages/definitely-fine` currently persists and loads scenarios, and which existing behaviors constrain a non-breaking refactor.

## Key Findings

- Scenario persistence is currently split between `src/index.ts` and `src/runtime-loader.ts`.
- `createScenario()` owns JSON save and delete behavior directly in `src/index.ts`.
- `createRuntime()` delegates scenario reads to `createRuntimeScenarioLoader()` in `src/runtime-loader.ts`.
- Runtime scenario loading is synchronous today, which is a major architectural constraint on any adapter abstraction.
- Existing tests lock in the current exported runtime names, option type locations, JSON filename convention, and cache behavior.

## Current Persistence Flow

### Scenario Save And Delete

`createScenario()` builds an in-memory rule set, then persists it using direct filesystem calls.

Relevant code:

- `packages/definitely-fine/src/index.ts:130-139`
- `packages/definitely-fine/src/index.ts:297-332`

Observed behavior:

- `saveSerializedScenario()` uses `mkdir()` and `writeFile()` directly.
- Scenarios are saved as pretty-printed JSON.
- Files are written to `{directory}/{scenarioId}.json`.
- `dispose()` deletes the persisted file using `rm(..., { force: true })`.

```mermaid
flowchart TD
  A[createScenario options.directory] --> B[build rules in memory]
  B --> C[scenario.save]
  C --> D[mkdir directory recursive]
  D --> E[write scenario JSON to scenarioId.json]
  B --> F[scenario.dispose]
  F --> G[rm scenarioId.json force true]
```

### Scenario Load And Runtime Cache

`createRuntime()` creates a synchronous loader that reads JSON files and caches loaded scenarios in memory.

Relevant code:

- `packages/definitely-fine/src/index.ts:351-373`
- `packages/definitely-fine/src/runtime-loader.ts:31-36`
- `packages/definitely-fine/src/runtime-loader.ts:126-160`
- `packages/definitely-fine/src/runtime-loader.ts:216-247`

Observed behavior:

- `getScenarioFilePath()` hardcodes the `{scenarioId}.json` convention.
- `loadPersistedScenario()` uses `readFileSync()`.
- Missing files return `undefined` instead of throwing.
- Invalid JSON or invalid serialized shape throws `ScenarioSerializationError`.
- `createRuntimeScenarioLoader()` caches both found scenarios and missing scenarios.
- Static `scenarioId` values are eagerly loaded once when `createRuntime()` runs.

```mermaid
flowchart TD
  A[createRuntime] --> B[createRuntimeScenarioLoader]
  B --> C{scenarioId provided}
  C -- no --> D[return undefined]
  C -- yes --> E{cache fresh}
  E -- yes --> F[return cached scenario or undefined]
  E -- no --> G[readFileSync scenarioId.json]
  G --> H{file exists}
  H -- no --> I[cache undefined]
  H -- yes --> J[parse and validate SerializedScenario]
  J --> K[validate throw-factory inputs]
  K --> L[cache scenario]
```

## Runtime Wrapper Constraint

The adapter abstraction cannot assume async loading without a larger runtime redesign.

Relevant code:

- `packages/definitely-fine/src/runtime-wrappers.ts:23-61`
- `packages/definitely-fine/src/runtime-wrappers.ts:63-153`
- `packages/definitely-fine/src/runtime-wrappers.ts:155-227`

Observed behavior:

- Wrapped sync functions call `loadRuntimeScenario()` inline during invocation.
- Wrapped async functions also call the same loader synchronously before deciding interception behavior.
- Service wrappers rely on the same synchronous load path for static optimization and per-method wrapping.

Implication:

- Any first-pass public adapter contract should support synchronous `load` behavior for runtime interception.
- Async-only adapters would require a larger API and behavior change than this refactor target appears to allow.

## Public Surface Constraints

Relevant code:

- `packages/definitely-fine/src/index.ts:81-91`
- `packages/definitely-fine/src/types.ts:173-178`
- `packages/definitely-fine/src/__tests__/package-surface.test.ts:60-99`
- `packages/definitely-fine/src/__tests__/package-surface.test.ts:101-142`
- `packages/definitely-fine/src/__tests__/index.test.ts:104-195`

Observed constraints:

- `ScenarioOptions` currently contains only `directory`.
- `RuntimeOptions` currently contains `enabled`, `scenarioId`, `directory`, `cache`, and `errorFactories`.
- Option types are intentionally defined in `index.ts`, not `types.ts`.
- The package surface test asserts the exact runtime value exports today:
  - `RuntimeConfigurationError`
  - `createRuntime`
  - `createScenario`
  - `getRuntimeScenarioId`
  - `runWithRuntimeScenarioContext`

Implication:

- Adding new value exports is possible, but it is a deliberate public-surface change that will require test updates.
- Adding new public types is less disruptive than adding new runtime value exports, but both need to be planned consciously.

## Behavior Locked In By Tests

Relevant code:

- `packages/definitely-fine/src/__tests__/scenario-save.test.ts`

Current tested behavior includes:

- runtime disabled mode skips persisted loading entirely
- `cache-forever` reuses the first loaded scenario
- TTL cache reloads on expiry
- missing scenario files behave as transparent fallthrough
- missing scenarios are cached too
- scenarios are saved as JSON under `${scenario.id}.json`
- `dispose()` is idempotent

## Risks

- Sync runtime loading is the largest design constraint.
- Current error messages reference filesystem paths; non-filesystem adapters will need an equivalent locator concept if similar diagnostics are desired.
- The persisted scenario id must match the requested scenario id today, which should remain true even if storage stops being path-based.

## Sources

- Local source: `packages/definitely-fine/src/index.ts`
- Local source: `packages/definitely-fine/src/runtime-loader.ts`
- Local source: `packages/definitely-fine/src/runtime-wrappers.ts`
- Local tests: `packages/definitely-fine/src/__tests__/scenario-save.test.ts`
- Local tests: `packages/definitely-fine/src/__tests__/package-surface.test.ts`
- Local tests: `packages/definitely-fine/src/__tests__/index.test.ts`
