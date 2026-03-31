# Context

## Source

- Source type: existing implementation planning directory
- Source artifact: `.agents/planning/2026-03-31-cross-process-intercept-testing/implementation/plan.md`
- Objective summary: implement the numbered cross-process interception testing plan in `packages/definitely-fine`, progressing one step-wave at a time through the shared Builder/Reviewer/Finalizer loop.
- Current planning focus: Step 8, which closes the objective with integration coverage, disposal/cache verification, and final package/workspace verification.

## Repo Patterns

- This repo is a pnpm workspace with packages under `packages/*`.
- Publishable packages are ESM-only with `license: MIT`, `type: module`, `files: ["dist"]`, export maps, and Node 22+ engines.
- Package builds use `tsdown src/index.ts --format esm --dts --publint`.
- Package typecheck uses `tsc --project tsconfig.json`, inheriting `noEmit` from `tsconfig.base.json`.
- Root verification commands are `pnpm lint`, `pnpm typecheck`, `pnpm build`, and `pnpm test`.
- Root ESLint rules require descriptive `@ts-expect-error` comments and forbid `@ts-ignore` / `@ts-nocheck`.

## Integration Points

- All current work remains in the existing core package at `packages/definitely-fine`.
- Step 8 builds on the live explicit runtime surface: `wrapSyncFunction(...)`, `wrapAsyncFunction(...)`, `wrapSyncServiceMethod(...)`, `wrapAsyncServiceMethod(...)`, `wrapSyncService(...)`, and `wrapAsyncService(...)`.
- Persisted scenario rules, loader cache policies, and `throw-factory` runtime behavior already exist, so this step should tighten integration and final verification rather than redesign the contract.
- The remaining gaps should be covered through the existing Vitest package test layout plus the repo-standard workspace verification commands from the root.

## Step 8 Acceptance Criteria

- Cross-process style integration coverage proves persisted scenarios execute through `createRuntime(...)` and the explicit wrapper APIs end to end.
- Disposal behavior remains correct under cache reload conditions and disabled runtime mode, including at least one adversarial persisted-scenario path.
- The final package slice passes focused Vitest coverage plus package `typecheck` and `build`.
- The final repo-standard `pnpm test`, `pnpm typecheck`, and `pnpm build` verification path is exercised before the objective is considered complete.

## Constraints

- Only Step 8 runtime tasks should be open in the current wave.
- Tasks should stay atomic and sequenced so the Builder can complete one narrow unit at a time.
- Planning work should not implement package code directly.
- The runtime task text should follow the live explicit wrapper names rather than the removed mixed wrapper APIs.
