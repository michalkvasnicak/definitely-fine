# Repository Guardrails

## Scope

- This repository is a pnpm workspace rooted at the repo root with packages in `packages/*`.
- Treat the root as ESM-only (`"type": "module"`) and keep package-level code aligned with Node 22+.

## Package Conventions

- Publishable packages should keep `"license": "MIT"`, `"type": "module"`, ESM export maps, and `dist` as the published output.
- Package builds use `tsdown` for ESM bundles and declaration output.
- Package typechecking should stay local to each package via `tsc --project tsconfig.json`, with `noEmit` inherited from shared tsconfig.

## Shared Tooling

- Reuse the shared root configs before introducing package-specific variants: `tsconfig.base.json`, `eslint.config.mjs`, and `prettier.config.mjs`.
- Root TypeScript config exists only as a workspace entrypoint (`tsconfig.json` extends `tsconfig.base.json` with empty `files`). Do not add root source inputs there unless the repo gains real root TypeScript sources.
- Prefer workspace-root commands for verification and release hygiene.

## Coding Standards

- Keep shared reusable type definitions in a sibling `types.ts` file next to the runtime file that uses them, and re-export them from the package entrypoint when they are part of the public surface.
- Keep function argument option types in the same file as the function that accepts them instead of moving those option shapes into `types.ts`.
- Prefix intentionally unused variables, parameters, caught errors, and destructured array entries with `_` so they remain lint-clean.
- Do not add `void _unused;` or similar statements for `_`-prefixed bindings; the `_` prefix is the supported way to mark intentional non-use.
- Do not use `as SomeType` assertions in TypeScript. Prefer type guards or other narrowing patterns, and only allow an assertion behind a documented `eslint-disable` comment when it is truly unavoidable.
- Keep function definitions to at most 3 parameters.
- Keep non-`types.ts` files at 500 lines or fewer.
- Prefer named top-level function declarations over top-level arrow-function assignments unless an arrow is required by the surrounding API shape.
- Add TSDoc commentaries to public API functions, and include at least one example usage block in each commentary so generated docs stay useful. Internal-only functions do not need TSDoc.
- Do not restate parameter types inside TSDoc comments; rely on the TypeScript signature for type information.

## Vitest Type Tests

- Keep tests in a `__tests__` directory that is a sibling of the code under test, while retaining the standard `.test.ts` suffix.
- For exported type-surface coverage, use Vitest `assertType()` in a normal `*.test.ts` file so the checks run under the existing workspace test command.
- Use descriptive `@ts-expect-error` comments for negative type assertions when needed; `@ts-ignore` and `@ts-nocheck` remain disallowed.
- Keep type tests focused on public contracts and import paths rather than internal implementation details so they can be reused across packages.

## Verification

- Run repo checks from the workspace root with `pnpm`.
- Core validation commands are:
  - `pnpm lint`
  - `pnpm lint:fix` when you need ESLint autofixes/formatting
  - `pnpm typecheck`
- `pnpm build`
- `pnpm test`

## Release And Git Hygiene

- Release workflows are managed from the root with Changesets (`pnpm changeset`, `pnpm release:check`, `pnpm release:version`, `pnpm release:publish`).
- Commits must satisfy commitlint conventional commit rules.
- Husky and lint-staged are part of the expected workflow; do not bypass them unless explicitly requested.

## Licensing

- Keep licensing centralized with the root `LICENSE` file plus `"license": "MIT"` in the root and each publishable package manifest.
