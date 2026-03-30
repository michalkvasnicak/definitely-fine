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
