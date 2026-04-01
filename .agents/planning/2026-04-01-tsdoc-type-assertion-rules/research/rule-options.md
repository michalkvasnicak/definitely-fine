# Rule Options Research

## Goal

Evaluate whether the requested policy can be enforced with existing ESLint rules, especially `typescript-eslint` and `eslint-plugin-jsdoc`.

## Summary Matrix

| Requirement                                                                 | Candidate rules                                                               | Feasible without custom code? | Notes                                                                                                      |
| --------------------------------------------------------------------------- | ----------------------------------------------------------------------------- | ----------------------------- | ---------------------------------------------------------------------------------------------------------- |
| Exported declarations must have docs                                        | `jsdoc/require-jsdoc`                                                         | Mostly yes                    | Requires explicit TS contexts for exported type aliases, interfaces, enums, and chosen declaration kinds.  |
| Each exported declaration must include a description                        | `jsdoc/require-description`                                                   | Yes                           | Scope should match exported declaration contexts.                                                          |
| Each exported declaration must have exactly one of `@public` or `@internal` | `jsdoc/check-tag-names`, `jsdoc/check-access`, `jsdoc/no-restricted-syntax`   | Yes, but via rule composition | `check-access` helps detect duplicate access tags, but `@internal` still needs selector-based enforcement. |
| `@param` should never be documented                                         | `jsdoc/check-tag-names` with `settings.jsdoc.tagNamePreference.param = false` | Yes                           | This directly bans `@param`; aliases stay disallowed unless explicitly permitted.                          |
| JSDoc/TSDoc types on `@param` or `@returns` should not be repeated          | `jsdoc/no-types`                                                              | Yes                           | Useful if any allowed tags still include type positions.                                                   |
| Type assertions should be disallowed                                        | `@typescript-eslint/consistent-type-assertions`                               | Partially                     | Built-in rule with `assertionStyle: "never"` still allows `as const` and `<const>`.                        |

## `typescript-eslint` Findings

### `@typescript-eslint/consistent-type-assertions`

- Supports `assertionStyle: "never"`.
- This bans normal `as` assertions and angle-bracket assertions.
- Important caveat: the rule explicitly allows const assertions such as:
  - `value as const`
  - `<const>value`
- This means it is not a perfect replacement if the desired policy is literally no assertions at all.

### `@typescript-eslint/no-unnecessary-type-assertion`

- Only flags assertions that do not change the type.
- Requires typed linting.
- This rule is complementary, not a replacement for a blanket assertion ban.

## `eslint-plugin-jsdoc` Findings

### `jsdoc/require-jsdoc`

- Can enforce documentation presence.
- Supports `publicOnly` to limit enforcement to exported declarations.
- Supports TypeScript-specific AST contexts such as:
  - `TSTypeAliasDeclaration`
  - `TSInterfaceDeclaration`
  - `TSEnumDeclaration`
  - `TSMethodSignature`
  - `TSPropertySignature`
- This appears suitable for exported API enforcement, though the exact context list must be chosen carefully.

### `jsdoc/require-description`

- Can require a non-empty description for a doc block.
- Can be scoped to the same TS declaration contexts.
- Works with normal block descriptions, so `@description` does not need to be mandatory.

### `jsdoc/check-tag-names`

- In TypeScript mode, `@internal` is recognized as a valid tag.
- `@public` is already a recognized JSDoc tag.
- The rule can blacklist tags via `settings.jsdoc.tagNamePreference`, which makes it suitable for banning `@param`.
- Important caveat: enabling `typed: true` would treat `@public` as redundant in TypeScript, which conflicts with the requested policy.

### `jsdoc/check-access`

- Detects multiple access-control tags on the same block.
- Detects mixing `@access public` with `@public`.
- Helps with the “at most one access tag” side of the requirement.
- Important caveat: it does not understand `@internal` as an access-control tag.

### `jsdoc/no-restricted-syntax`

- Can inspect JSDoc AST structure with selectors.
- This appears strong enough to enforce both:
  - missing access tag: no `@public` or `@internal`
  - conflicting access tags: both `@public` and `@internal`
- This is the likely way to express the exact one-of requirement without writing a new custom rule.

### `jsdoc/no-types`

- Removes type annotations from `@param` and `@returns`.
- Useful for TypeScript repos.
- Not sufficient by itself for the stronger policy of “no `@param` tags at all”.

## Recommended Enforcement Shape

1. Use `eslint-plugin-jsdoc` for exported-symbol docs.
2. Use `jsdoc/require-jsdoc` for doc presence.
3. Use `jsdoc/require-description` for non-empty descriptions.
4. Use `jsdoc/check-tag-names` plus settings to ban `@param`.
5. Use `jsdoc/no-restricted-syntax` to enforce exactly one of `@public` or `@internal`.
6. Replace the current custom syntax restriction with `@typescript-eslint/consistent-type-assertions` when allowing `as const` is acceptable.
7. Keep a custom restriction only if the policy later changes to ban `as const` too.

## Decision Flow

```mermaid
flowchart TD
  A[Need exported API docs] --> B[jsdoc/require-jsdoc]
  B --> C[jsdoc/require-description]
  C --> D[Need @public or @internal]
  D --> E[jsdoc/check-tag-names validates tags]
  D --> F[jsdoc/no-restricted-syntax enforces one-of]
  A --> G[Need no @param]
  G --> H[jsdoc/check-tag-names blacklist @param]
  I[Need no type assertions] --> J{Allow as const?}
  J -->|Yes| K[@typescript-eslint/consistent-type-assertions never]
  J -->|No| L[keep custom syntax restriction or custom replacement]
```

## User Constraints Confirmed During Research

- `as const` is allowed.
- The preferred built-in replacement is `@typescript-eslint/consistent-type-assertions` with a no-assertions configuration.

## Open Design Questions For Later Steps

- Should the new docs policy apply only to exported top-level declarations, or also to exported members inside exported interfaces/types?
- Should access tags be required on re-export-only surfaces, or only where the actual declaration lives?
- Should `@returns` remain allowed when it carries prose only, or should the docs style prefer description text and examples over tag-heavy blocks?

## External Sources

- `typescript-eslint` rule docs: `https://typescript-eslint.io/rules/consistent-type-assertions/`
- `typescript-eslint` rule docs: `https://typescript-eslint.io/rules/no-unnecessary-type-assertion/`
- `eslint-plugin-jsdoc` README: `https://github.com/gajus/eslint-plugin-jsdoc`
- `eslint-plugin-jsdoc` rule docs: `https://raw.githubusercontent.com/gajus/eslint-plugin-jsdoc/main/docs/rules/require-jsdoc.md`
- `eslint-plugin-jsdoc` rule docs: `https://raw.githubusercontent.com/gajus/eslint-plugin-jsdoc/main/docs/rules/require-description.md`
- `eslint-plugin-jsdoc` rule docs: `https://raw.githubusercontent.com/gajus/eslint-plugin-jsdoc/main/docs/rules/no-types.md`
- `eslint-plugin-jsdoc` rule docs: `https://raw.githubusercontent.com/gajus/eslint-plugin-jsdoc/main/docs/rules/require-tags.md`
- `eslint-plugin-jsdoc` rule docs: `https://raw.githubusercontent.com/gajus/eslint-plugin-jsdoc/main/docs/rules/check-tag-names.md`
- `eslint-plugin-jsdoc` rule docs: `https://raw.githubusercontent.com/gajus/eslint-plugin-jsdoc/main/docs/rules/no-restricted-syntax.md`
- `eslint-plugin-jsdoc` rule docs: `https://raw.githubusercontent.com/gajus/eslint-plugin-jsdoc/main/docs/rules/check-access.md`
- `eslint-plugin-jsdoc` settings docs: `https://raw.githubusercontent.com/gajus/eslint-plugin-jsdoc/main/docs/settings.md`
