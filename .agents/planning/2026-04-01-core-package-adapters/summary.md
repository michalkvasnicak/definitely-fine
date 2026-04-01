# Project Summary

## Artifacts Created

- `rough-idea.md`
- `idea-honing.md`
- `research/current-architecture.md`
- `research/adapter-seams.md`
- `research/default-path-inference.md`
- `design/detailed-design.md`
- `implementation/plan.md`
- `summary.md`

## Design Overview

This planning session produced a design for refactoring the `definitely-fine` core package to use a documented scenario adapter abstraction.

The design keeps the existing package API stable while replacing hardcoded filesystem persistence with a full-lifecycle adapter contract shared by `createScenario()` and `createRuntime()`.

The default adapter remains file-backed and JSON-based, but it now standardizes automatic storage under:

`node_modules/.cache/definitely-fine/scenarios`

The built-in file adapter will infer that path from the installed package location and fail fast with a clear error if inference is not possible or the path is not writable.

Custom adapters are part of the public package surface and are designed to be straightforward to implement.

## Implementation Plan Overview

The implementation plan breaks the work into six incremental steps:

1. Introduce the public adapter types and option shapes.
2. Implement the built-in file adapter and path inference.
3. Refactor runtime loading to use the adapter.
4. Refactor scenario save and dispose to use the adapter.
5. Export and document the adapter surface.
6. Add final integration and type coverage for default and custom flows.

Each step is intended to be test-driven and ends with a working, demoable increment.

## Areas That May Need Further Refinement

- The exact runtime export names for the built-in file adapter factory can still be finalized during implementation.
- Error-message wording for path inference and adapter-backed validation may need small iteration once tests are written.
- Local development behavior outside a normal installed-package layout should be verified during implementation, since default path inference intentionally fails fast when it cannot identify a containing `node_modules` directory.

## Suggested Next Steps

1. Review `design/detailed-design.md` and `implementation/plan.md`.
2. Start implementation from Step 1 of `implementation/plan.md`.
3. Validate the path-inference behavior early, since it is the main new default-behavior change.

## Ralph Loop Handoff

When you want to start implementation, run one of these yourself:

`ralph run --config presets/pdd-to-code-assist.yml --prompt "Implement .agents/planning/2026-04-01-core-package-adapters/implementation/plan.md"`

or

`ralph run -c ralph.yml -H builtin:pdd-to-code-assist -p "Implement .agents/planning/2026-04-01-core-package-adapters/implementation/plan.md"`
