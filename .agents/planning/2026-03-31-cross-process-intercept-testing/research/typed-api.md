# Typed API Research

## Goal

The builder API must be fully typed, including:

- Valid service names and method names
- Valid function names
- Valid return values for stubbed results
- Valid error-factory input and output contracts where possible

The typing source will be imported from the system under test.

## Typing Strategy

The most practical model is to require the user to provide a compile-time registry type describing interceptable targets.

Example shape:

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

With a contract like this, the builder can constrain:

- `service('payments').method('authorize')`
- `function('generateId')`
- `returns(...)` to the concrete return type of the selected call target
- `throwsFactory('paymentDeclined', { reason: '...' })` to known factory keys and their inputs

## Why A Contract Type Is Better Than Direct Reflection

TypeScript types are erased at runtime. The library cannot discover callable names from a type import at runtime.

That means the design should separate:

- Compile-time validation through a generic contract type
- Runtime lookup through string identifiers persisted in JSON and interpreted by the SUT interceptor

## Recommended Public API Shape

Use a builder with chained narrowing so each selection step tightens valid next methods.

```mermaid
flowchart TD
    C[SUT Contract Type] --> SB[Scenario Builder<SUT>]
    SB --> S[service(name)]
    S --> M[method(name)]
    SB --> F[fn(name)]
    M --> A[action for inferred return type]
    F --> A
    A --> W[write JSON scenario]
```

Desirable API characteristics:

- Generic parameter only appears once at scenario creation.
- Service and function names use keyof-driven literals.
- Return typing unwraps `Promise<T>` so `returns(value)` can accept the resolved value for async functions.
- Call number should be a positive integer at runtime, but TypeScript will likely only enforce `number` statically unless branded helper types are introduced.

## Key Type Utilities Needed

- `keyof` extraction for service names and function names
- method-name filtering to exclude non-functions
- parameter and return-type extraction
- `Awaited<T>` for async return values

## Risk Areas

- If the SUT contract includes overloaded functions, the builder API can become ambiguous.
- If service names are not naturally expressed as string keys, users may need a mapping layer.
- Error factory typing is only enforceable if factories are also modeled in the imported contract type.

## User Decision On Error Factories

The API should offer and typecheck error-factory names.

Implication:

- The SUT contract should include a typed `errors` registry.
- The builder should constrain `throwsFactory(name, input)` to known factory names and their corresponding input types.
- The runtime should receive a matching runtime registry so serialized factory names can be resolved to concrete error constructors or factory functions.

## Research Conclusion

The design should assume an explicit user-supplied contract type rather than trying to infer types from live runtime objects. That gives the strongest compile-time guarantees while staying compatible with JSON-backed cross-process execution.
