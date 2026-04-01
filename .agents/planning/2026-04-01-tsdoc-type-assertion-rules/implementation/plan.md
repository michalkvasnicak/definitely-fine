# Plan

1. Step 1 - Add jsdoc plugin baseline wiring
   - Demo: `eslint.config.mjs` loads `eslint-plugin-jsdoc`, workspace dependencies include it, and the existing lint rule test surface can prove the plugin is active without enabling the stricter exported API policy yet.
   - Expected wave: add the dependency and config wiring; add a focused regression that exercises a simple jsdoc rule and rerun the existing lint-rule tests.
2. Step 2 - Replace the custom assertion ban
   - Demo: standard `as SomeType` assertions fail through `@typescript-eslint/consistent-type-assertions` while `as const` still passes.
   - Expected wave: swap the TypeScript-specific assertion rule, update the assertion regressions, and keep the change scoped to TS files.
3. Step 3 - Require exported docs and descriptions
   - Demo: exported declarations without doc blocks or with empty descriptions fail lint, while documented exported declarations pass.
   - Expected wave: enable jsdoc doc-presence and description enforcement for the intended exported declaration contexts and add focused fixtures.
4. Step 4 - Enforce exactly one access tag
   - Demo: exported API docs pass only when they include exactly one of `@public` or `@internal`.
   - Expected wave: compose the jsdoc access-tag rules and selector checks, then cover missing-tag and double-tag failures with focused regressions.
5. Step 5 - Ban `@param` and preserve allowed tags
   - Demo: exported API docs using `@param` fail lint, while approved tags such as `@public`, `@internal`, `@returns`, and `@example` still pass.
   - Expected wave: configure the tag policy, add regressions for banned and allowed tags, and keep aliases from slipping through.
6. Step 6 - Validate against real package exports
   - Demo: the stricter rules run against the actual packages with only intended violations, and any necessary source docs or context refinements are applied.
   - Expected wave: run lint on real sources, refine contexts/selectors, and add regressions for any real-world edge cases discovered.
7. Step 7 - Final verification and hardening
   - Demo: the repo passes the required validation commands and the final rule set is locked in by regression coverage.
   - Expected wave: clean up the lint-rule coverage, run root validation, and resolve any final config or source-level fallout.
