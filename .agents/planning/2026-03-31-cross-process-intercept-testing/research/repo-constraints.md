# Repo Constraints

## Workspace Findings

- The repository is a pnpm workspace rooted at the repo root.
- The root and publishable packages are ESM-only (`"type": "module"`).
- Root and package manifests require Node `>=22`.
- Package builds use `tsdown` to emit ESM bundles and declarations.
- Package-level typechecking uses `tsc --project tsconfig.json`.
- Testing in the workspace is currently driven by `vitest` from the root.

## Implications For The Library

- The library should be designed as an ESM-first package with declaration output.
- Node `>=22` allows direct reliance on modern `node:fs/promises`, `node:path`, and `node:os` APIs without compatibility layers.
- A file-backed scenario store is consistent with the current package constraints and avoids requiring extra infrastructure such as sockets, Redis, or a broker process.
- The initial package can likely live as a new workspace package following the existing `packages/*` conventions.

## Packaging Shape

Recommended package shape:

- One core package for scenario definition, persistence, and runtime matching.
- Keep framework adapters optional unless a concrete need appears later.
- Export builder types from the main entrypoint so the same package can be imported by both the test process and the system under test.

## Constraints Table

| Area    | Constraint  | Effect                                                        |
| ------- | ----------- | ------------------------------------------------------------- |
| Runtime | Node `>=22` | Use modern Node APIs directly                                 |
| Modules | ESM-only    | Avoid CommonJS-specific loading paths                         |
| Build   | `tsdown`    | Design exports for bundle + d.ts generation                   |
| Typing  | local `tsc` | Public API types must be explicit and stable                  |
| Testing | `vitest`    | Prefer examples and verification around Vitest-friendly flows |

## References

- Workspace root manifest: `/Users/mskr/Work/brosoft/definitely-fine/package.json`
- Core package manifest: `/Users/mskr/Work/brosoft/definitely-fine/packages/definitely-fine/package.json`
- Next.js package manifest: `/Users/mskr/Work/brosoft/definitely-fine/packages/nextjs/package.json`
