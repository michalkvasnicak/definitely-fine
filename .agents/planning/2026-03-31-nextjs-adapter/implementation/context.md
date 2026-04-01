# Context

## Source

- Source type: existing PDD implementation directory at `.agents/planning/2026-03-31-nextjs-adapter/implementation/`
- Objective: implement the Next.js adapter plan incrementally, one step-wave at a time
- Current planner responsibility: keep only the active step's runtime-task wave seeded for the Builder

## Original Request Summary

Step 1 introduces core-owned runtime scenario context primitives using Node.js `AsyncLocalStorage` without changing runtime interception behavior yet. The slice should add a small context module with a minimal public export so framework adapters can establish request-scoped scenario context, then prove the behavior with focused tests and package-surface assertions.

## Repo Patterns

- The monorepo is a pnpm workspace with packages under `packages/*` and ESM-only package output.
- Public package APIs live from `src/index.ts` and should include TSDoc with example usage.
- Shared reusable types belong in sibling `types.ts` files when they are part of runtime-adjacent public surface.
- Tests live beside source under `src/__tests__` and type-surface checks use Vitest `assertType()`.
- Root ESLint forbids TypeScript `as` assertions by default and also enforces a maximum of two function parameters.

## Relevant Integration Points

- `packages/definitely-fine/src/index.ts` currently exports the core runtime and scenario APIs.
- `packages/definitely-fine/src/types.ts` contains the public reusable core type surface.
- `packages/nextjs/src/index.ts` is still an empty scaffold and will depend on the core Step 1 exports in later steps.
- The detailed design prefers small public core helpers: `runWithRuntimeScenarioContext(...)` and optionally `getRuntimeScenarioId()`.

## Acceptance Criteria For Step 1

1. Core owns a request-scoped scenario context module backed by `AsyncLocalStorage`.
2. The context shape stays limited to `scenarioId?: string`.
3. The core package exposes the minimal adapter-facing helper surface needed for later Next.js work.
4. Focused tests prove the context runner sets and restores the current scenario id across async boundaries.
5. Package-surface or type tests cover the new core exports.
6. Runtime interception behavior stays otherwise unchanged in this step.

## Constraints

- Keep this wave limited to Step 1; do not queue Step 2 runtime-refactor work yet.
- The Builder should make the smallest correct core-only change.
- Verification for this wave should stay focused on core tests and type/package-surface coverage rather than full workspace validation.
