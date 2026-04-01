# Idea Honing

## Question 1

What should stay stable in the public API of `definitely-fine` during this refactor, and what is allowed to change?

## Answer 1

The public API should remain the same. This refactor should not require changes to the main package surface.

The new capability is that users can provide a different scenario loader/adapter.

The default behavior should remain file-backed, using JSON file storage, but the storage path should be inferred automatically from a location that is stable across the test process and the system under test. One proposed approach is to infer a shared location relative to `node_modules` and store scenarios in a cache-like directory there.

If users want a different storage path, they should be able to instantiate their own file-storage adapter with a custom path.

### Notes / Alternatives Considered

- Keep current behavior entirely as-is internally: rejected because the package should support pluggable scenario loading.
- Require users to pass a path even for the default case: rejected because the default should be inferred automatically.

## Question 2

What is the minimum adapter capability we want to support in v1: only loading existing scenarios, or the full lifecycle the current file system implementation handles such as save, list, delete, and related metadata operations?

## Answer 2

The adapter abstraction must support the full lifecycle. It should fully replace the hardcoded file system management that exists today.

That includes the complete set of scenario persistence operations currently handled by the built-in file-system implementation, rather than only loading existing scenarios.

## Question 3

Since the main public API should stay the same, where should custom adapter configuration enter the system: through an existing options object if one already exists, through new optional exports for advanced setup, or through some other non-breaking extension point?

## Answer 3

If a developer wants to override the default scenario loader, they should pass the adapter through runtime options.

This keeps the default flow unchanged while providing a non-breaking extension point for advanced use cases.

## Question 4

For the default file-storage adapter, what should happen if the inferred shared path cannot be determined or is not writable: fail fast with a clear error, fall back to a temp directory, or use some other behavior?

## Answer 4

The default file-storage adapter should fail fast with a clear error if the inferred shared path cannot be determined or is not writable.

Fallback behavior such as switching to a temp directory should not be used.

## Question 5

Should custom adapters be treated as a documented public extension surface with exported adapter types/interfaces and a built-in file adapter export, or do you want only runtime support with minimal public typing?

## Answer 5

Custom adapters should be treated as a documented public extension surface.

The package should expose the necessary adapter types/interfaces publicly, and the built-in file adapter should also be available as a public export.

## Question 6

What are the success criteria for this refactor from your perspective? For example: no breaking API changes, current behavior preserved with the default adapter, custom adapters easy to implement, specific tests added, or documentation/examples updated.

## Answer 6

Success criteria:

- Current behavior is preserved with the default adapter.
- Custom adapters are straightforward to implement.
- Tests prove both the default-adapter flow and custom-adapter flow.

## Question 7

For the built-in file adapter, do you want the design to standardize a specific inferred cache directory strategy now, or is it enough for the design to define the rule at a higher level: infer a shared writable path from the installed package location and store scenarios there?

## Answer 7

The design should standardize a specific cache directory strategy.

It is not enough to define only a high-level rule.

## Question 8

What exact cache directory convention do you want for the default file adapter? For example, should it resolve from the installed package location to a fixed folder such as `node_modules/.cache/definitely-fine/scenarios`, or do you want a different specific path?

## Answer 8

Use a fixed inferred path based on the installed package location:

`node_modules/.cache/definitely-fine/scenarios`

This should be the standardized default cache directory for the built-in file adapter.

## Question 9

Are there any additional constraints we should capture before closing requirements clarification, such as concurrency concerns, scenario naming/versioning compatibility, migration expectations, or support boundaries for custom adapters?

## Answer 9

No additional special constraints were identified.

The solution should stay simple.
