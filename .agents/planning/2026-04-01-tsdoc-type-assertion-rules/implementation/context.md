# Context

## Source

- Source type: existing implementation planning directory
- Primary artifact: `.agents/planning/2026-04-01-tsdoc-type-assertion-rules/implementation/plan.md`
- Original request: implement the TSDoc and type-assertion lint plan end to end through the Ralph build loop

## Current Repo State

- Root ESLint config lives in `eslint.config.mjs` and already uses the flat-config `defineConfig(...)` shape with `@eslint/js` and `typescript-eslint` recommended config.
- The current type-assertion ban is a TypeScript-only `no-restricted-syntax` selector on `TSAsExpression` in `eslint.config.mjs`.
- Focused lint-policy regression coverage already exists in `eslint-rules.test.ts` and shells out to `pnpm exec eslint --stdin --stdin-filename ...`.
- Root verification commands are `pnpm lint`, `pnpm typecheck`, `pnpm test`, and `pnpm build` from the workspace root.

## Integration Points

- `package.json`: add `eslint-plugin-jsdoc` as a root dev dependency.
- `eslint.config.mjs`: register the jsdoc plugin and baseline TypeScript-oriented jsdoc settings without enabling the stricter exported API rules yet.
- `eslint-rules.test.ts`: extend the existing lint-rule regression surface with a minimal check that proves the plugin is loaded and evaluating at least one jsdoc rule.

## Acceptance Criteria

- Step 1 adds `eslint-plugin-jsdoc` to the workspace dev dependencies.
- Step 1 wires the plugin into the flat ESLint config in a way that is consistent with the existing repo config structure.
- Step 1 does not yet turn on the stricter exported-declaration documentation policy from later steps.
- A focused test demonstrates the plugin is active, and the existing lint-rule regressions still pass.
- Only Step 1 runtime tasks are opened in the queue during this wave.

## Constraints And Patterns

- Keep changes minimal and aligned with the existing root ESLint structure.
- Do not create future-step queue items until Step 1 is fully closed.
- Use focused verification inside the Builder task rather than broad workspace validation in this first wave.
- Respect repo guardrails: ESM-only config, pnpm workspace commands, and no TypeScript `as SomeType` assertions in repo code unless explicitly suppressed.
- Public package API functions live from package entrypoints such as `packages/*/src/index.ts`; internal exported helpers in supporting modules are not yet required to carry Step 3 TSDoc.
