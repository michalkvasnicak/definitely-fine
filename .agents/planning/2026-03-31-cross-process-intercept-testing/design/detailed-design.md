# Detailed Design

## Overview

This project defines a Node.js testing library for cross-process interception of functions and service methods in a system under test (SUT). The test process creates typed interception scenarios, stores them as JSON files by unique scenario id, and passes the chosen scenario id into the SUT runtime. The SUT wraps functions or services with this library, and each wrapped call decides whether to:

- return a configured value
- throw a configured error
- fall through to the original implementation

The first version is intentionally narrow:

- matching is based only on target identity plus call number
- scenarios are persisted as JSON files
- runtime call counters are stored in memory inside the SUT process
- missing or disposed scenarios fall through silently
- runtime misconfiguration, such as a missing error factory registration, throws a configuration error

The design prioritizes deterministic testing, strong compile-time typing, and a minimal runtime surface that works in ESM-only Node `>=22` environments.

## Detailed Requirements

The library must satisfy the following requirements.

1. It must support cross-process interception where the test process defines a scenario and the SUT process consumes it.
2. It must support intercepting service methods by `service name + method name + call number`.
3. It must support intercepting standalone functions by `function name + call number`.
4. It must allow configured actions to either return a custom result or throw an error.
5. It must support throwing plain `Error` instances from a provided message string.
6. It must support throwing custom error types through named error factories.
7. It must expose a builder API that generates a unique scenario id when creating a scenario.
8. Scenarios must be stored as JSON files named with the scenario id.
9. Scenarios must be disposable.
10. Missing or disposed scenarios must fall through silently to the original implementation.
11. The builder API must be fully typed.
12. The builder API must typecheck service names, method names, function names, return values, and error-factory names.
13. The typing source must come from a type imported from the SUT.
14. Users must explicitly wrap functions and service methods in the SUT.
15. The runtime API must support both wrapping individual methods and wrapping whole service objects.
16. Duplicate rules for the same target and call number must be rejected as an error.
17. Call counts must be tracked per scenario and target name across the whole process.
18. The active scenario id must be passed explicitly into runtime setup.
19. Runtime cache policy for scenario file loading must be configurable.
20. Both synchronous and asynchronous functions must be supported.
21. For async targets, `returns(...)` must be typed to the resolved value rather than `Promise<T>`.
22. The first version must not support argument-based matching or custom predicates.
23. Runtime cache policy must support only `cache-forever` or expiration time in milliseconds.
24. Wrapper APIs must be typechecked against `SutContract` so undeclared targets cannot be wrapped.
25. Runtime setup must support disabling scenario loading entirely to avoid production overhead.

## Architecture Overview

The system has two cooperating halves:

- Builder side in the test process
- Runtime side in the SUT process

The scenario JSON file is the contract between them.

```mermaid
flowchart LR
    TP[Test Process] --> SB[Scenario Builder<SutContract>]
    SB --> SF[(scenario-id.json)]
    RP[Runtime Setup] --> LR[Scenario Loader]
    LR --> SF
    RP --> WR[Function and Service Wrappers]
    WR --> MT[In-memory Matcher and Counters]
    LR --> MT
    MT -->|matched return| RV[Configured result]
    MT -->|matched throw| ER[Configured error]
    MT -->|no match| OR[Original implementation]
```

### High-Level Flow

1. The test process creates a scenario through a typed builder.
2. The builder validates duplicate rules and serializes a JSON file.
3. The test process passes the generated scenario id to the SUT runtime setup.
4. The SUT creates wrappers around functions or service objects.
5. Each wrapped call loads or reuses the scenario definition according to cache policy.
6. The runtime increments the in-memory call count for the scenario and target.
7. If a rule matches the current call number, the runtime executes the configured action.
8. Otherwise the wrapper calls the original implementation.

## Components and Interfaces

### 1. Contract Type

The public API is parameterized by a user-supplied contract type imported from the SUT codebase.

Recommended shape:

```ts
type SutContract = {
  services: {
    payments: {
      authorize(input: { amount: number }): Promise<{ ok: true }>;
      refund(input: { id: string }): Promise<{ refunded: true }>;
    };
  };
  functions: {
    generateId(prefix: string): string;
  };
  errors: {
    paymentDeclined(input: { reason: string }): Error;
  };
};
```

This type is compile-time only. It is not reflected at runtime.

### 2. Scenario Builder

The builder API creates, validates, and persists scenario definitions.

Responsibilities:

- generate unique scenario ids
- define intercept rules for service methods and functions
- typecheck names and return values
- typecheck error-factory names and inputs
- reject duplicate `target + callNumber` rules
- persist JSON scenario files
- dispose scenarios by deleting their JSON files

Illustrative API:

```ts
const scenario = await createScenario<SutContract>({
  directory: ".tmp/scenarios",
})
  .service("payments")
  .method("authorize")
  .onCall(2)
  .returns({ ok: true })
  .service("payments")
  .method("refund")
  .onCall(1)
  .throwsFactory("paymentDeclined", { reason: "blocked" })
  .fn("generateId")
  .onCall(3)
  .throwsMessage("boom");

await scenario.save();
const scenarioId = scenario.id;
```

Design notes:

- `createScenario` returns a mutable builder that accumulates rules.
- `save()` persists the JSON file.
- `dispose()` deletes the JSON file and is idempotent.
- The chained API narrows valid next operations based on prior selections.

### 3. Scenario Loader

The runtime loader resolves a scenario definition by id and cache policy.

Responsibilities:

- build the scenario file path from the configured directory and scenario id
- load and parse the JSON file
- cache or re-read definitions depending on cache policy
- treat missing files as no active scenario and silently fall through

Proposed runtime setup:

```ts
const runtime = createRuntime<SutContract>({
  enabled: true,
  scenarioId,
  directory: ".tmp/scenarios",
  cache: { policy: "cache-forever" },
  errorFactories: {
    paymentDeclined: (input) => new PaymentDeclinedError(input.reason),
  },
});
```

Suggested cache policies:

- `cache-forever`: load once per scenario id for the life of the runtime
- `ttl`: cache entries expire after `ttlMs`

If `enabled` is `false`, the runtime must bypass scenario loading and matching entirely so wrapped code behaves like a thin pass-through.

### 4. Wrapper API

The runtime exposes explicit wrapper helpers because interception depends on opt-in instrumentation.

Required forms:

- wrap standalone functions
- wrap individual service methods
- wrap whole service objects

Illustrative API:

```ts
const wrappedGenerateId = runtime.wrapFunction("generateId", generateId);

const wrappedAuthorize = runtime.wrapServiceMethod(
  "payments",
  "authorize",
  payments.authorize,
);

const wrappedPayments = runtime.wrapService("payments", payments);
```

Behavior:

- wrappers preserve the original parameter list and return type
- wrappers support both sync and async originals
- wrappers delegate to the matcher before running the original function
- whole-service wrapping only wraps callable methods represented in the service object type
- wrappers are compile-time constrained to names declared in `SutContract`
- wrapped implementations must be structurally compatible with the selected contract entry

Typing rules:

- `wrapFunction("generateId", fn)` is only valid if `generateId` exists in `SutContract['functions']`
- `wrapServiceMethod("payments", "authorize", fn)` is only valid if both names exist in `SutContract['services']`
- `wrapService("payments", serviceObject)` is only valid if `serviceObject` is compatible with `SutContract['services']['payments']`

This keeps the runtime wrapper surface aligned with the same contract type used by the scenario builder.

### 5. Matcher And Counter Store

The matcher combines loaded rules with runtime call counts.

Responsibilities:

- normalize target identity
- increment per-scenario, per-target counters in memory
- resolve the current call number
- choose a matching action or fall through

Target identity model:

```ts
type TargetKey = `service:${string}:${string}` | `function:${string}`;
```

Counter storage model:

- process-local in-memory map
- keyed by scenario id, then target key
- shared across all wrapped instances in the process

This satisfies the requirement that call numbers are counted across the whole process rather than per object instance.

### 6. Error Factory Registry

Named error factories bridge typed scenario configuration and runtime error construction.

Responsibilities:

- accept a runtime registry of factory functions keyed by error-factory name
- resolve a serialized error-factory instruction into a concrete `Error`
- throw a runtime configuration error if a referenced factory is missing

Illustrative runtime registry:

```ts
errorFactories: {
  paymentDeclined: (input) => new PaymentDeclinedError(input.reason),
}
```

### 7. Disposal API

Disposal is builder-driven and file-backed.

Responsibilities:

- delete the scenario JSON file by id
- allow repeated disposal without failing
- rely on runtime cache policy to control how quickly running processes stop using removed scenarios

## Data Models

### Scenario File

The scenario file contains only static configuration, not mutable invocation state.

```ts
type SerializedScenario = {
  id: string;
  version: 1;
  createdAt: string;
  rules: SerializedRule[];
};
```

### Rules

```ts
type SerializedRule = {
  target: SerializedTarget;
  callNumber: number;
  action: SerializedAction;
};

type SerializedTarget =
  | { kind: "service-method"; service: string; method: string }
  | { kind: "function"; function: string };

type SerializedAction =
  | { kind: "return"; value: unknown }
  | { kind: "throw-message"; message: string }
  | { kind: "throw-factory"; factory: string; input?: unknown };
```

### Runtime State

```ts
type RuntimeState = Map<string, Map<string, number>>;
```

Interpretation:

- outer key: scenario id
- inner key: normalized target key
- value: number of times that target has been invoked in the current process

### Configuration Objects

```ts
type ScenarioOptions = {
  directory: string;
};

type RuntimeOptions<Errors> = {
  enabled?: boolean;
  scenarioId: string;
  directory: string;
  cache: { policy: "cache-forever" } | { policy: "ttl"; ttlMs: number };
  errorFactories?: Errors;
};
```

## Error Handling

The library should distinguish between expected no-match behavior and actual configuration failures.

### Silent Fallthrough Cases

- runtime is disabled
- scenario file does not exist
- scenario file was disposed
- no rule matches the current target and call number

In all of these cases, the wrapper calls the original implementation.

### Configuration Errors

The runtime should throw a dedicated configuration error when:

- a serialized rule references an error factory that is not registered
- the scenario JSON is structurally invalid
- a wrapper is invoked with a target name that does not correspond to its configured runtime expectations

Suggested error classes:

- `ScenarioConfigurationError`
- `ScenarioSerializationError`

### Builder Errors

The builder should reject and throw when:

- duplicate rules are defined for the same target and call number
- invalid call numbers such as zero or negative values are provided
- persistence fails due to filesystem errors

### Error Resolution Flow

```mermaid
flowchart TD
    C[Wrapped call] --> S{Scenario available?}
    S -->|no| O[Call original]
    S -->|yes| M{Rule matches?}
    M -->|no| O
    M -->|yes return| R[Return configured value]
    M -->|yes throw-message| E1[Throw new Error(message)]
    M -->|yes throw-factory| F{Factory registered?}
    F -->|yes| E2[Throw factory-produced Error]
    F -->|no| CE[Throw ScenarioConfigurationError]
```

## Testing Strategy

Testing should validate both the type layer and runtime behavior.

### Type-Level Tests

Use Vitest type assertions with `assertType()` for positive and negative type-focused tests, pairing negative cases with `@ts-expect-error` where needed to assert rejected usages.

Verify:

- invalid service names fail
- invalid method names fail
- invalid function names fail
- `returns(...)` enforces the correct direct or awaited return type
- `throwsFactory(...)` enforces factory names and input types

Testing notes:

- Positive type expectations should use `assertType()` directly in Vitest test files.
- Negative expectations can live in the same test files using `@ts-expect-error` on intentionally invalid calls.
- The current root ESLint config already allows `@ts-expect-error` comments when they include a description of at least 10 characters, so test files should use descriptive directives rather than requiring a config change.

This keeps type-oriented tests close to the runtime API examples while remaining compatible with the repository lint rules.

### Runtime Unit Tests

Validate:

- scenario id generation and file persistence
- duplicate-rule rejection
- correct target normalization
- in-memory call counting behavior
- sync function wrapping
- async function wrapping
- service method wrapping
- whole-service wrapping
- throw-message behavior
- throw-factory behavior
- missing/disposed scenario silent fallthrough
- runtime disabled bypass behavior
- missing error-factory runtime failure
- cache policy behavior

### Integration Tests

Add end-to-end tests that simulate:

1. test process creates a scenario file
2. runtime loads the scenario by id
3. wrapped SUT function or service executes across multiple calls
4. configured nth-call interception occurs
5. scenario disposal changes behavior according to cache policy

### Demo-Oriented Verification

Each incremental implementation step should leave the package in a demoable state where:

- a scenario can be created from the test side
- a wrapped function or service can be executed in a separate process or simulated runtime
- the configured return/throw behavior can be observed deterministically

## Appendices

### Technology Choices

#### JSON File Storage

Pros:

- simple and explicit
- easy to inspect during test failures
- no extra infrastructure
- compatible with the requirement for disposable scenario files

Cons:

- shared filesystem dependency between test and SUT processes
- cache invalidation policy must be designed carefully
- JSON cannot directly serialize class instances

Decision:

- use JSON for static scenario definitions only

#### In-Memory Runtime Counters

Pros:

- avoids writes on every intercepted call
- fits long-lived process and server use cases
- simpler than synchronizing mutable state through files

Cons:

- counters are process-local
- disposal effects depend on cache policy rather than centralized mutable state

Decision:

- keep counters in memory in the SUT process

#### Cache Policy Shape

Pros:

- `cache-forever` gives the lowest interception overhead
- TTL-based caching gives a simple time-based freshness model without filesystem-specific checks

Cons:

- disposal may not be observed immediately
- TTL-based behavior introduces time sensitivity into some tests

Decision:

- support only `cache-forever` and `ttl` with `ttlMs`

#### Explicit Wrapping

Pros:

- deterministic integration point
- no monkey-patching or global instrumentation
- works with both individual methods and service objects

Cons:

- requires user opt-in at integration sites
- cannot intercept unwrapped calls

Decision:

- require explicit wrapping in the first version

#### Typed Wrapping Against `SutContract`

Pros:

- prevents drift between declared interceptable targets and actual wrapped targets
- ensures the builder and runtime operate on the same target vocabulary
- catches interception mistakes at compile time

Cons:

- users must keep `SutContract` up to date before adding new wrappers

Decision:

- wrapper APIs must be constrained by `SutContract`

#### Runtime Disable Switch

Pros:

- production can keep the same wrapped codepaths without scenario-loading overhead
- test-only interception stays a runtime concern rather than requiring separate production code

Cons:

- adds one runtime branch before matching

Decision:

- runtime setup exposes `enabled` to disable loading and matching entirely

### Research Findings

Key findings consolidated from research:

- The repo is ESM-only and targets Node `>=22`.
- Package builds use `tsdown` and declarations are first-class outputs.
- File-watch APIs exist in Node, but they are not the best correctness foundation for this use case.
- Strong typing is best achieved through an explicit imported contract type rather than runtime introspection.
- Error factories must be serialized by name and resolved in the SUT runtime.

### Alternative Approaches Considered

#### Mutable Scenario Files With Persisted Counters

Rejected because:

- every intercepted call would need a file write
- higher complexity and lower performance
- unnecessary for the expected long-lived process use case

#### Global Monkey-Patching

Rejected because:

- it is more invasive
- harder to reason about across processes
- weaker fit for typed explicit target selection

#### Argument-Based Matching In V1

Deferred because:

- it increases API and serialization complexity
- target identity plus call number is enough for the first release

### Key Constraints And Limitations

- The library cannot infer names from types at runtime; names are validated at compile time and serialized as strings.
- Whole-service wrapping only works for methods visible on the provided object shape.
- Process-local call counters mean the same scenario used by multiple SUT processes will not share invocation counts.
- Cache policy directly affects how quickly disposal is observed.
- Type-safe wrapping requires users to declare interceptable targets in `SutContract` before wrapping them.
