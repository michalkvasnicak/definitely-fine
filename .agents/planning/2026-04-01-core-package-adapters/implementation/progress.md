## Current Step

5. Step 5 - Export and document the adapter surface

## Active Wave

- `code-assist:core-package-adapters:step-05:export-file-adapter-surface`
- `code-assist:core-package-adapters:step-05:document-adapter-surface-package-slice`

## Verification Notes

- Active task: `code-assist:core-package-adapters:step-05:export-file-adapter-surface`
- Working files:
- `packages/definitely-fine/src/file-scenario-adapter.ts`
- `packages/definitely-fine/src/__tests__/scenario-save-adapter.test.ts`
- `packages/definitely-fine/src/index.ts`
- `packages/definitely-fine/src/types.ts`
- `packages/definitely-fine/src/__tests__/package-surface.test.ts`
- `packages/definitely-fine/src/__tests__/public-types.test.ts`
- `packages/definitely-fine/src/__tests__/index.test.ts`
- Intended checks:
- `pnpm exec vitest run packages/definitely-fine/src/__tests__/index.test.ts packages/definitely-fine/src/__tests__/package-surface.test.ts packages/definitely-fine/src/__tests__/public-types.test.ts`
- `pnpm --filter definitely-fine typecheck`
- `pnpm --filter definitely-fine build`
- `pnpm exec eslint packages/definitely-fine/src/index.ts packages/definitely-fine/src/file-scenario-adapter.ts packages/definitely-fine/src/types.ts packages/definitely-fine/src/__tests__/index.test.ts packages/definitely-fine/src/__tests__/package-surface.test.ts packages/definitely-fine/src/__tests__/public-types.test.ts`
- Notes:
  - Step 4 is complete: `createScenario(...).save()` and `.dispose()` now resolve through either an explicit adapter or the built-in file adapter, and focused persistence coverage already proves adapter precedence plus failure surfacing.
  - Step 5 should stay narrow to public-surface polish only: expose the built-in file adapter intentionally from `definitely-fine`, make any necessary adapter-factory option types part of the documented contract, and add adapter-specific examples without widening into Step 6 end-to-end integration coverage.
  - The Step 5 wave is split so the first task only exports the adapter surface and tightens focused source plus built-package surface coverage, while the second task adds public adapter-flow TSDoc/examples and reruns the same package-slice verification family to close the step.
  - 2026-04-01 planner: queue advance after the final Step 4 review found no remaining open Step 4 tasks, so planning moved directly into Step 5. Current handoff is `code-assist:core-package-adapters:step-05:export-file-adapter-surface`, with the documentation/package-slice closer blocked behind it.

## Completed Steps

- Step 1 - Introduce public adapter types and resolution utilities
  - Closed wave items:
    - `code-assist:core-package-adapters:step-01:public-adapter-types`
    - `code-assist:core-package-adapters:step-01:adapter-resolution-utilities`
  - Outcome: adapter-facing public types and option unions are in place, and internal selection helpers exist without changing live save/load behavior.

- Step 2 - Implement the built-in file adapter
  - Closed wave items:
    - `code-assist:core-package-adapters:step-02:file-adapter-explicit-directory`
    - `code-assist:core-package-adapters:step-02:file-adapter-default-path-inference`
    - `code-assist:core-package-adapters:step-02:file-adapter-failure-coverage`
  - Outcome: the standalone file adapter is implemented and verified for explicit-directory behavior, inferred default storage, and stable fail-fast diagnostics without yet changing live runtime or scenario persistence paths.

- Step 3 - Move runtime loading onto the adapter boundary
  - Closed wave items:
    - `code-assist:core-package-adapters:step-03:route-runtime-loading-through-adapter`
    - `code-assist:core-package-adapters:step-03:custom-adapter-runtime-coverage-package-slice`
  - Outcome: `createRuntime(...)` now resolves scenario loading through either an explicit adapter or the built-in file adapter, and focused runtime coverage proves both custom-adapter happy-path loading and ttl-driven reload behavior without pulling save/dispose forward.

- Step 4 - Move scenario save and dispose onto the adapter boundary
  - Closed wave items:
    - `code-assist:core-package-adapters:step-04:route-scenario-save-through-adapter`
    - `code-assist:core-package-adapters:step-04:route-scenario-dispose-through-adapter-package-slice`
    - `code-assist:core-package-adapters:step-04:custom-adapter-save-delete-ready-package-slice`
  - Outcome: `createScenario(...).save()` and `.dispose()` now persist through either an explicit adapter or the built-in file adapter, and focused custom-adapter coverage proves save/delete success, failure surfacing, and adapter-over-directory precedence without widening into public export work.
