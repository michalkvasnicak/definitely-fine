# Detailed Design

## Overview

This change strengthens the repository's lint policy in two related areas:

1. Exported API declarations must have symbol-level TSDoc/JSDoc with:
   - a non-empty description
   - exactly one access marker: `@public` or `@internal`
   - no `@param` tags
2. General TypeScript type assertions should be disallowed through built-in `typescript-eslint` rules rather than the current custom syntax selector, while still allowing `as const`.

The implementation should prefer existing ecosystem rules over custom repository-specific logic. The target outcome is a stricter and more maintainable ESLint configuration that better encodes the repository's API documentation standards.

## Detailed Requirements

### Confirmed Requirements

- Enforce stricter documentation rules for exported declarations.
- Each exported function, type, and similar exported API surface should have TSDoc/JSDoc.
- Each exported declaration's doc block must include either `@public` or `@internal`.
- Each exported declaration's doc block must include a description.
- Parameter types must never be documented in comments because TypeScript already provides type information.
- `@param` should be disallowed entirely.
- General type assertions should be disallowed.
- `as const` should remain allowed.
- Replace the current custom assertion enforcement with `@typescript-eslint/consistent-type-assertions`.

### Derived Requirements

- The new lint policy must fit the repository's flat ESLint config in `eslint.config.mjs`.
- The new lint policy should be covered by lint regression tests in `eslint-rules.test.ts`.
- The configuration should minimize custom rules where built-in rules or established plugins can express the policy.
- The resulting lint behavior should be understandable from configuration and test coverage.

### Assumptions To Review

- The policy applies to exported top-level declarations that define public API surface.
- The policy does not require separate access tags on re-export-only statements if no declaration-local doc block exists.
- The policy is aimed at exported declarations such as:
  - exported functions
  - exported consts with function/object API meaning
  - exported classes
  - exported type aliases
  - exported interfaces
  - exported enums
- `@returns` remains allowed when it contains prose only and no type annotation.

## Architecture Overview

The design changes only linting and lint-rule regression coverage. No runtime package behavior changes.

```mermaid
flowchart TD
  A[eslint.config.mjs] --> B[typescript-eslint rules]
  A --> C[eslint-plugin-jsdoc rules]
  B --> D[@typescript-eslint/consistent-type-assertions]
  C --> E[jsdoc/require-jsdoc]
  C --> F[jsdoc/require-description]
  C --> G[jsdoc/check-tag-names]
  C --> H[jsdoc/no-restricted-syntax]
  C --> I[jsdoc/check-access]
  J[eslint-rules.test.ts] --> K[assertion rule regression tests]
  J --> L[TSDoc policy regression tests]
```

### Enforcement Flow

```mermaid
flowchart LR
  A[Exported declaration] --> B{Has doc block?}
  B -->|No| C[lint error]
  B -->|Yes| D{Has description?}
  D -->|No| C
  D -->|Yes| E{Has exactly one of @public/@internal?}
  E -->|No| C
  E -->|Yes| F{Contains @param?}
  F -->|Yes| C
  F -->|No| G[passes doc policy]
```

## Components And Interfaces

## 1. ESLint Config Changes

Primary file:

- `eslint.config.mjs`

Responsibilities:

- add `eslint-plugin-jsdoc`
- configure plugin settings for TypeScript-oriented doc parsing
- replace the current custom assertion ban with `@typescript-eslint/consistent-type-assertions`
- add exported-symbol documentation enforcement

Planned rule responsibilities:

- `@typescript-eslint/consistent-type-assertions`
  - configure to ban standard assertions while allowing `as const`
- `jsdoc/require-jsdoc`
  - require documentation on exported declarations in selected TS contexts
- `jsdoc/require-description`
  - require a non-empty description in those doc blocks
- `jsdoc/check-tag-names`
  - validate allowed tags
  - blacklist `@param`
- `jsdoc/check-access`
  - detect duplicate access-control tag usage where applicable
- `jsdoc/no-restricted-syntax`
  - require at least one of `@public` or `@internal`
  - forbid blocks that contain both `@public` and `@internal`

Design note:

- `jsdoc/check-tag-names` should not use `typed: true` because that would treat `@public` as redundant in TypeScript and conflict with the desired policy.

## 2. Exported Declaration Context Selection

This design depends on selecting the correct AST contexts for exported declarations.

Candidate contexts include:

- `FunctionDeclaration`
- `VariableDeclaration`
- `ClassDeclaration`
- `TSTypeAliasDeclaration`
- `TSInterfaceDeclaration`
- `TSEnumDeclaration`

Implementation detail should use the most targeted `publicOnly` and context filtering available in `eslint-plugin-jsdoc` to avoid over-enforcing on non-exported internals.

## 3. Regression Test Coverage

Primary file:

- `eslint-rules.test.ts`

Responsibilities:

- verify allowed assertion syntax behavior
- verify disallowed assertion syntax behavior
- verify required doc presence for exported declarations
- verify missing description failures
- verify missing `@public` / `@internal` failures
- verify dual `@public` + `@internal` failures
- verify `@param` failures
- verify accepted `@returns` prose if retained

## Data Models

There are no runtime data-model changes. The effective data model is lint configuration plus rule-test fixtures.

Conceptual policy model:

```mermaid
classDiagram
  class ExportedDeclaration {
    +kind
    +isExported
    +hasDocBlock
    +hasDescription
    +hasPublicTag
    +hasInternalTag
    +hasParamTag
  }

  class AssertionExpression {
    +kind
    +isConstAssertion
  }

  ExportedDeclaration --> ExportedDeclaration : validated by jsdoc rules
  AssertionExpression --> AssertionExpression : validated by typescript-eslint rules
```

Validation rules implied by this model:

- exported declarations must have `hasDocBlock = true`
- exported declarations must have `hasDescription = true`
- exported declarations must satisfy exactly one of:
  - `hasPublicTag = true`
  - `hasInternalTag = true`
- exported declarations must have `hasParamTag = false`
- assertion expressions must be rejected unless they are const assertions accepted by the built-in rule behavior

## Error Handling

This work changes developer feedback rather than runtime behavior.

### Lint Error Strategy

- Missing docs should produce explicit rule errors tied to exported declarations.
- Missing description should produce a direct description-focused error.
- Missing access marker should produce a targeted error indicating that one of `@public` or `@internal` is required.
- Conflicting access markers should produce a targeted error indicating that both tags cannot coexist.
- Presence of `@param` should produce a targeted error indicating that parameter docs are disallowed in this TypeScript repo.
- Assertion errors should come from `@typescript-eslint/consistent-type-assertions`, keeping the message aligned with the ecosystem rule unless a wrapper message remains necessary.

### Failure Modes

- Overly broad AST contexts could force docs on non-exported or non-API declarations.
- Incomplete AST contexts could miss some exported declaration kinds.
- `eslint-plugin-jsdoc` selector rules may be correct but brittle if written too narrowly.
- Moving from the custom assertion selector to the built-in rule may change the exact error text and accepted syntax surface.

### Mitigations

- keep regression tests focused on representative exported declaration forms from this repo
- prefer a small number of explicit declaration fixtures over generic snapshots
- verify both positive and negative examples for each rule dimension

## Testing Strategy

## Lint Rule Regression Tests

Update `eslint-rules.test.ts` to cover:

- standard `as SomeType` assertion fails
- angle-bracket assertion fails if parser context permits it
- `as const` passes
- exported function without docs fails
- exported type alias without docs fails
- exported interface without docs fails
- exported declaration with docs but no description fails
- exported declaration with description but no `@public` or `@internal` fails
- exported declaration with both `@public` and `@internal` fails
- exported declaration with `@param` fails
- exported declaration with description and exactly one access tag passes

## Workspace Verification

Run from repo root:

- `pnpm lint`
- `pnpm typecheck`
- `pnpm test`

`pnpm build` is lower-value for this change but still useful if repository norms require full validation.

## Rollout Strategy

- implement rules first
- add tests that define the intended policy boundary
- run lint to discover existing violations
- either fix affected docs in the same change or stage follow-up work if the violation count is unexpectedly large

## Appendices

## Technology Choices

### `@typescript-eslint/consistent-type-assertions`

Pros:

- built-in maintained rule
- replaces custom syntax selector
- matches user preference to allow `as const`

Cons:

- less strict than the current custom selector if the repo later wants to ban const assertions too

Decision:

- Use this built-in rule.

### `eslint-plugin-jsdoc`

Pros:

- mature plugin for JSDoc/TSDoc-style enforcement
- supports TypeScript mode and TS AST contexts
- can express most of the requested policy without custom repo code

Cons:

- exact `@public` / `@internal` one-of enforcement requires composed rules and selectors rather than one simple option

Decision:

- Use `eslint-plugin-jsdoc` as the primary doc-policy enforcement mechanism.

## Research Findings

- The repo currently has no exported-symbol doc enforcement.
- The repo currently bans `TSAsExpression` through custom `no-restricted-syntax` configuration.
- `eslint-plugin-jsdoc` can require doc presence and descriptions.
- `eslint-plugin-jsdoc` can directly ban `@param` through tag-name preferences.
- `eslint-plugin-jsdoc` can likely enforce the `@public` / `@internal` requirement through selector composition.
- `@typescript-eslint/consistent-type-assertions` is suitable because `as const` is intentionally allowed.

## Alternative Approaches

### Keep The Existing Custom Assertion Ban

Rejected because:

- user explicitly prefers the built-in `typescript-eslint` rule
- `as const` should remain allowed

### Add A New Custom ESLint Rule For TSDoc Access Tags

Rejected for now because:

- `eslint-plugin-jsdoc` appears capable of expressing the policy through composition
- custom rule maintenance would be more expensive than configuration if selectors are sufficient

### Use `eslint-plugin-tsdoc` Instead Of `eslint-plugin-jsdoc`

Rejected for this design because:

- `eslint-plugin-tsdoc` is primarily syntax validation, not policy composition
- the requested requirements are more about presence and policy than basic TSDoc parsing correctness

## Source References

- Local: `eslint.config.mjs`
- Local: `eslint-rules.test.ts`
- Local: `packages/definitely-fine/src/index.ts`
- Local: `packages/definitely-fine/src/types.ts`
- Local: `packages/nextjs/src/index.ts`
- External: `https://typescript-eslint.io/rules/consistent-type-assertions/`
- External: `https://typescript-eslint.io/rules/no-unnecessary-type-assertion/`
- External: `https://github.com/gajus/eslint-plugin-jsdoc`
- External: `https://raw.githubusercontent.com/gajus/eslint-plugin-jsdoc/main/docs/rules/require-description.md`
- External: `https://raw.githubusercontent.com/gajus/eslint-plugin-jsdoc/main/docs/rules/no-types.md`
- External: `https://raw.githubusercontent.com/gajus/eslint-plugin-jsdoc/main/docs/rules/require-tags.md`
- External: `https://raw.githubusercontent.com/gajus/eslint-plugin-jsdoc/main/docs/rules/check-tag-names.md`
- External: `https://raw.githubusercontent.com/gajus/eslint-plugin-jsdoc/main/docs/rules/no-restricted-syntax.md`
- External: `https://raw.githubusercontent.com/gajus/eslint-plugin-jsdoc/main/docs/rules/check-access.md`
