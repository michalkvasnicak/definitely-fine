# Project Summary

## Overview

This planning session turned the rough idea of stricter TSDoc and type-assertion rules into a concrete design and implementation plan.

The proposed solution:

- replaces the current custom type-assertion ban with `@typescript-eslint/consistent-type-assertions`
- uses `eslint-plugin-jsdoc` to enforce exported-symbol documentation policy
- requires exported declarations to have:
  - a doc block
  - a non-empty description
  - exactly one of `@public` or `@internal`
- bans `@param` in TypeScript API docs
- preserves `as const`

## Artifacts Created

- `.agents/planning/2026-04-01-tsdoc-type-assertion-rules/rough-idea.md`
- `.agents/planning/2026-04-01-tsdoc-type-assertion-rules/idea-honing.md`
- `.agents/planning/2026-04-01-tsdoc-type-assertion-rules/research/current-state.md`
- `.agents/planning/2026-04-01-tsdoc-type-assertion-rules/research/rule-options.md`
- `.agents/planning/2026-04-01-tsdoc-type-assertion-rules/design/detailed-design.md`
- `.agents/planning/2026-04-01-tsdoc-type-assertion-rules/implementation/plan.md`
- `.agents/planning/2026-04-01-tsdoc-type-assertion-rules/summary.md`

## Design Highlights

- `@typescript-eslint/consistent-type-assertions` is the chosen assertion rule because it bans standard assertions while allowing `as const`.
- `eslint-plugin-jsdoc` is the chosen documentation-policy mechanism because it can enforce presence, descriptions, forbidden tags, and selector-based access-tag rules.
- The `@public` / `@internal` requirement is expected to be enforced through composed `jsdoc` rules rather than a new custom lint rule.
- Regression coverage in `eslint-rules.test.ts` is part of the design, not an afterthought.

## Implementation Plan Highlights

- Start by adding `eslint-plugin-jsdoc` and wiring it into the flat ESLint config.
- Replace the custom assertion restriction with `@typescript-eslint/consistent-type-assertions`.
- Add doc-presence and description enforcement for exported declarations.
- Add exact-one access-tag enforcement for `@public` / `@internal`.
- Ban `@param` and validate the resulting policy against real package exports.
- Finish with regression coverage and full workspace validation.

## Areas To Watch

- Exported declaration context selection may need iteration to avoid over-enforcing on non-API declarations.
- Selector-based enforcement for the access tags should stay readable and well-tested.
- Existing exported types in files like `packages/definitely-fine/src/types.ts` are likely to require follow-up documentation updates when the rules are enabled.

## Suggested Next Steps

1. Review `design/detailed-design.md` for the remaining assumptions about exported declaration scope.
2. Review `implementation/plan.md` and confirm the step breakdown matches how you want to ship the change.
3. Start implementation using the plan.

## Ralph Loop Handoff

When you want to start implementation, run one of these yourself:

- `ralph run --config presets/pdd-to-code-assist.yml --prompt "Implement the plan in .agents/planning/2026-04-01-tsdoc-type-assertion-rules/implementation/plan.md"`
- `ralph run -c ralph.yml -H builtin:pdd-to-code-assist -p "Implement the plan in .agents/planning/2026-04-01-tsdoc-type-assertion-rules/implementation/plan.md"`
