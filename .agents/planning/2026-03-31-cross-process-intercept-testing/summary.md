# Project Summary

## Artifacts Created

- `rough-idea.md` - original project idea
- `idea-honing.md` - interactive requirements clarification log
- `research/repo-constraints.md` - workspace and packaging constraints
- `research/cross-process-architecture.md` - JSON-backed runtime architecture research
- `research/typed-api.md` - typed builder and wrapper API research
- `design/detailed-design.md` - standalone detailed design document
- `implementation/plan.md` - incremental implementation plan with checklist

## Design Overview

The planned library is a typed Node.js interception system for tests that operate across processes. The test process creates scenarios as JSON files keyed by generated scenario ids. The SUT process explicitly wraps functions or services, loads the scenario by id, tracks call counts in memory, and either returns configured values, throws configured errors, or falls through to the original implementation.

Key design decisions:

- explicit wrapping instead of monkey-patching
- static JSON scenario files
- in-memory per-process call counters
- matching by target identity plus call number only in v1
- typed contract with `services`, `functions`, and `errors`
- wrapper APIs constrained by `SutContract`
- runtime disable switch for production
- cache policies limited to `cache-forever` and TTL-based refresh
- type-oriented tests centered on Vitest `assertType()` with descriptive `@ts-expect-error` directives for invalid cases

## Implementation Plan Overview

The implementation plan breaks the work into 8 incremental steps:

1. package scaffolding and core types
2. scenario ids and JSON persistence
3. typed builder chains
4. runtime loading, disable switch, and caching
5. typed function interception
6. typed service interception
7. error-factory execution and configuration errors
8. end-to-end hardening and repository verification

Each step is intended to produce a working, demoable increment.

## Areas That May Need Further Refinement

- exact public package name
- exact file path strategy for scenario directories in consuming applications
- whether future versions should add argument-based matching or shared counters across multiple SUT processes

## Suggested Next Steps

1. Review `design/detailed-design.md` and `implementation/plan.md`
2. Pick the package name and intended public entrypoint names if you want them finalized before coding
3. Start implementation from Step 1 of `implementation/plan.md`

## Ralph Loop Handoff

When you want to start implementation, run one of these yourself:

- `ralph run --config presets/pdd-to-code-assist.yml --prompt "Implement Step 1 from .agents/planning/2026-03-31-cross-process-intercept-testing/implementation/plan.md"`
- `ralph run -c ralph.yml -H builtin:pdd-to-code-assist -p "Implement Step 1 from .agents/planning/2026-03-31-cross-process-intercept-testing/implementation/plan.md"`
