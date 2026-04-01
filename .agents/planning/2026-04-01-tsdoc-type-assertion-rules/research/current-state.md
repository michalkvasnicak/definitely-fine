# Current Repo State

## Scope

This research captures the current ESLint setup, the existing type-assertion enforcement, and the likely codebase impact of stricter exported-symbol documentation rules.

## Current ESLint Configuration

- Root lint config lives in `eslint.config.mjs`.
- The repo uses a single flat ESLint config for workspace code.
- Active lint plugins/configs relevant to this work:
  - `@eslint/js`
  - `typescript-eslint` recommended config
  - `@eslint-community/eslint-plugin-eslint-comments`
  - `eslint-plugin-prettier`
- The repo does not currently include `eslint-plugin-jsdoc` or `eslint-plugin-tsdoc`.

## Current Type Assertion Enforcement

- Type assertions are currently blocked with a custom `no-restricted-syntax` selector in `eslint.config.mjs`.
- The selector bans `TSAsExpression` with the message:
  - `Do not use \`as SomeType\` assertions. Refactor to a type guard or add a documented eslint-disable when unavoidable.`
- This is covered by lint regression tests in `eslint-rules.test.ts`.
- The current policy is therefore already stricter than the default `typescript-eslint` recommended config.

## Current TSDoc/JSDoc Enforcement

- There is no current lint rule enforcing docs on exported declarations.
- There is no current lint rule requiring:
  - a TSDoc/JSDoc description
  - `@public` or `@internal`
  - absence of `@param`
- Existing comment-description enforcement only applies to ESLint directive comments via `@eslint-community/eslint-comments/require-description`.

## Likely Impact Areas

- The biggest immediate impact is `packages/definitely-fine/src/types.ts`.
  - It exports many public types and currently has little to no symbol-level documentation.
- Public package entrypoints already contain some API docs, but they do not currently require access tags.
- Files most likely to need follow-up updates if stricter lint rules are enabled:
  - `packages/definitely-fine/src/index.ts`
  - `packages/definitely-fine/src/types.ts`
  - `packages/definitely-fine/src/runtime-loader.ts`
  - `packages/definitely-fine/src/runtime-matcher.ts`
  - `packages/definitely-fine/src/file-scenario-adapter.ts`
  - `packages/nextjs/src/index.ts`

## Key Files Reviewed

- `eslint.config.mjs`
- `eslint-rules.test.ts`
- `package.json`
- `packages/definitely-fine/src/index.ts`
- `packages/definitely-fine/src/types.ts`
- `packages/nextjs/src/index.ts`

## Configuration Relationship

```mermaid
flowchart TD
  A[eslint.config.mjs] --> B[shared JS/TS workspace rules]
  A --> C[TS-only no-restricted-syntax selector]
  C --> D[ban TSAsExpression]
  A --> E[ban-ts-comment policy]
  F[eslint-rules.test.ts] --> G[regression coverage for lint policy]
  G --> D
```

## Observations

- Replacing the current assertion rule with a built-in rule may reduce custom configuration, but it can also weaken enforcement depending on whether `as const` should remain banned.
- The repo already has policy-level guidance in `AGENTS.md` that public APIs should have TSDoc examples and that `as SomeType` assertions should not be used.
- The lint configuration does not yet encode those documentation requirements.

## Sources

- Local repo file: `eslint.config.mjs`
- Local repo file: `eslint-rules.test.ts`
- Local repo file: `packages/definitely-fine/src/index.ts`
- Local repo file: `packages/definitely-fine/src/types.ts`
- Local repo file: `packages/nextjs/src/index.ts`
