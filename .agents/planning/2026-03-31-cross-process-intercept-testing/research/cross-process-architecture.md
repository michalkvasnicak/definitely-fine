# Cross-Process Architecture Research

## Problem Framing

The library needs two cooperating sides:

- A builder API used in the test process to create a scenario with a unique id and serialize expectations.
- A runtime API used in the system under test to resolve an interception decision for a concrete call.

Because scenarios must be stored as JSON files and be disposable, file-backed coordination is the primary transport.

## Recommended Coordination Model

Use a single JSON scenario file per scenario id, with all expectations stored up front and runtime call history appended by controlled updates.

Recommended high-level flow:

```mermaid
flowchart LR
    T[Test Process] --> B[Typed Scenario Builder]
    B --> F[(scenario-id.json)]
    S[System Under Test] --> R[Interceptor Runtime]
    R --> F
    R --> D{Rule matched?}
    D -->|yes| A[Return value or throw error]
    D -->|no| P[Proceed with original implementation]
    R --> F
```

## Matching Model

The user requirement points to two selector families:

- `service name + method name + call number`
- `function name + call number`

Research conclusion:

- Persist rules in normalized form with an explicit `target.kind` discriminator: `service-method` or `function`.
- Resolve `call number` per target identity, not globally across the whole scenario.
- Track observed call counts in scenario state so the runtime can decide whether the current invocation is the configured nth call.

Suggested normalized target model:

```ts
type Target =
  | { kind: "service-method"; service: string; method: string }
  | { kind: "function"; function: string };
```

## Storage Semantics

Recommended scenario file contents:

- Scenario metadata: `id`, `createdAt`, optional `expiresAt`, status.
- Static rules: serialized intercept definitions written by the builder.
- Mutable runtime state: per-target call counters, matched actions, disposal marker.

This supports both deterministic matching and post-test inspection.

## File Update Strategy

Avoid depending exclusively on filesystem watch events for correctness.

Reasoning:

- Node exposes `fs.watch()` and promise-based watch APIs, but the docs explicitly call out caveats for watcher behavior across platforms.
- Plain file reads plus atomic replace-on-write are simpler and more deterministic for a test library.

Recommended approach:

- Builder writes the full scenario file before the SUT starts using the scenario id.
- Runtime reads the file on each intercepted call or caches with an mtime-based refresh policy.
- Runtime updates mutable state using write-to-temp then `rename()` to replace the scenario file atomically.
- Disposal should be represented explicitly in JSON and followed by file deletion when safe.

```mermaid
sequenceDiagram
    participant Test as Test Process
    participant File as Scenario JSON
    participant SUT as SUT Runtime

    Test->>File: create scenario-id.json
    SUT->>File: read scenario
    SUT->>SUT: increment target call count
    SUT->>File: write temp + rename
    SUT->>SUT: return configured result or throw configured error
    Test->>File: dispose scenario
```

## Error Representation

Cross-process error transfer cannot serialize class instances directly in JSON.

Research conclusion:

- Persist an error _instruction_, not an error instance.
- Support two serialized modes:
  - `message`: throw `new Error(message)`
  - `factory`: persist a factory key plus payload, and require the runtime to resolve that key from a registered error-factory map

Suggested shape:

```ts
type SerializedThrow =
  | { kind: "message"; message: string }
  | { kind: "factory"; factory: string; input?: unknown };
```

This keeps JSON portable while allowing custom error classes in the SUT process.

## Lifecycle And Disposal

Disposable scenarios should have explicit states:

- `active`
- `disposed`
- `expired` if time-based cleanup is added later

Recommended behavior:

- Disposed scenarios no longer match new calls.
- Runtime treats missing or disposed scenario files as a no-op and falls through to the original implementation unless the user opts into strict mode.
- Builder disposal should be idempotent.

## Decisions Confirmed With The User

- Access to a missing or disposed scenario should fall through silently.
- Runtime call counters should live in memory inside the system under test process, not in JSON.
- JSON files store static scenario definitions only; mutable invocation state is process-local.

## Updated Runtime Model

The scenario file is now best treated as immutable configuration after creation.

Implications:

- The builder writes rules once.
- The SUT runtime loads rules for a scenario id and caches them.
- The interceptor maintains per-scenario, per-target invocation counters in memory.
- Disposal can delete the JSON file, while already-running processes may continue using cached rules until they reload or the scenario is explicitly invalidated.

This model is a better fit for long-lived server processes and avoids repeated file writes on every intercepted call.

```mermaid
flowchart LR
    T[Test Process] --> F[(scenario-id.json)]
    F --> L[Runtime loader/cache]
    L --> C[(in-memory call counters)]
    S[Intercepted SUT call] --> M[matcher]
    M --> C
    M --> A{nth call matched?}
    A -->|yes| X[return value or throw error]
    A -->|no| P[proceed normally]
```

## References

- Node.js FS docs: https://nodejs.org/docs/latest-v22.x/api/fs.html
- Node.js OS docs: https://nodejs.org/docs/latest-v22.x/api/os.html
