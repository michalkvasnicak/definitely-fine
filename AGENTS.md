# Repository Guardrails

## Scope

- This repository is a pnpm workspace rooted at the repo root with publishable packages in `packages/*` and private example apps in `examples/*`.
- Treat the root as ESM-only (`"type": "module"`) and keep package-level code aligned with Node 22+.

## Package Conventions

- Publishable packages should keep `"license": "MIT"`, `"type": "module"`, ESM export maps, and `dist` as the published output.
- Package builds use `tsdown` for ESM bundles and declaration output.
- Package typechecking should stay local to each package via `tsc --project tsconfig.json`, with `noEmit` inherited from shared tsconfig.

## Shared Tooling

- Reuse the shared root configs before introducing package-specific variants: `tsconfig.base.json`, `eslint.config.mjs`, and `prettier.config.mjs`.
- Reuse the root `dependency-cruiser.config.mjs` for architectural dependency rules before introducing package-specific dependency-cruiser overrides.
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

## Argument Structure

- Keep function declarations, class constructors, and class methods to at most 3 parameters.
- When an API needs more than 3 inputs, collapse the extra inputs into a single options object instead of adding more positional parameters.
- Prefer positional parameters only when the values are required and their meaning is obvious at the callsite.
- Group optional behavior, flags, and tuning values into an options object with a named type declared in the same file as the function or method.
- When mixing positional arguments and an options object, keep the options object as the final parameter.
- Do not split a single cohesive options object back into multiple primitive parameters just to avoid creating a type.

- Example:

```ts
type RenderScenarioOptions = {
  theme?: "light" | "dark";
  retries?: number;
};

function renderScenario(
  id: string,
  source: URL,
  options: RenderScenarioOptions = {},
) {
  // ...
}
```

- Example:

```ts
type ScenarioServiceOptions = {
  cache?: boolean;
};

class ScenarioService {
  constructor(
    storage: IScenarioStorageAdapter,
    logger: Logger,
    options: ScenarioServiceOptions = {},
  ) {
    // ...
  }

  load(name: string, version: string, options: ScenarioServiceOptions = {}) {
    // ...
  }
}
```

- Counterexample:

```ts
function renderScenario(
  id: string,
  source: URL,
  theme: "light" | "dark",
  retries: number,
) {
  // ...
}
```

- Counterexample:

```ts
class ScenarioService {
  constructor(
    storage: IScenarioStorageAdapter,
    logger: Logger,
    cache: boolean,
    retries: number,
  ) {
    // ...
  }

  load(name: string, version: string, cache: boolean, retries: number) {
    // ...
  }
}
```

## TypeScript Documentation

- Every exported declaration should be explicitly marked with exactly one of `@public` or `@internal` so the intended API surface is obvious in both source and generated docs.
- Require descriptive prose only for `@public` exports; internal exports may use minimal documentation when the access tag alone is sufficient.
- Require TSDoc comments with descriptive prose on exported TypeScript property signatures, such as properties of exported interfaces and exported object type aliases, so option and config surfaces stay documented at the member level. This currently applies to property signatures rather than interface methods.
- Require at least one `@example` block on each public exported function or class so usage is visible without reading tests or implementation details.
- Prefer documenting TypeScript exports at the declaration site instead of relying on barrel re-exports to communicate visibility or API intent.
- Do not use `@param`, `@arg`, or duplicated type annotations in TSDoc for TypeScript code; let the TypeScript signature carry parameter and type information.

## Service Structure

- Place service contracts in `services/interfaces/` and concrete implementations in `services/impls/` so dependency direction stays explicit and enforceable.
- Name service interfaces with an `I` prefix such as `IScenarioStorageAdapter`, and name concrete classes by behavior such as `JsonScenarioStorageAdapter`.
- Keep `services/interfaces/*` dependency-light: they may import shared types, but must not depend on runtime orchestration modules, entrypoints, or implementation classes.
- Keep `services/impls/*` depending on `services/interfaces/*` and neutral helpers only; do not make implementations import from higher-level runtime modules when a small shared utility can hold that logic instead.
- The root `dependency-cruiser.config.mjs` enforces deterministic guardrails here: no circular source dependencies, no service imports from package entrypoints, restricted local imports for `services/interfaces/*`, restricted local imports for `services/impls/*`, and neutral-only local imports for `services/utils/*`.
- When a package exposes a default built-in service implementation, export the class from the package entrypoint and keep any legacy factory wrapper as a thin compatibility shim rather than the primary implementation.
- Example:
  `src/services/interfaces/IScenarioStorageAdapter.ts` defines the contract, `src/services/impls/JsonScenarioStorageAdapter.ts` implements it, and `src/services/utils/get-scenario-file-path.ts` holds shared path logic used by both runtime and service layers.
- Counterexample:
  `src/runtime-loader.ts` defines `getScenarioFilePath()` and `src/file-scenario-adapter.ts` imports it directly while also defining the adapter contract in `src/types.ts`; this mixes layers and makes dependency boundaries harder to enforce.

## Vitest Type Tests

- Keep tests in a `__tests__` directory that is a sibling of the code under test, while retaining the standard `.test.ts` suffix.
- For exported type-surface coverage, use Vitest `assertType()` in a normal `*.test.ts` file so the checks run under the existing workspace test command.
- Use descriptive `@ts-expect-error` comments for negative type assertions when needed; `@ts-ignore` and `@ts-nocheck` remain disallowed.
- Keep type tests focused on public contracts and import paths rather than internal implementation details so they can be reused across packages.

## Verification

- Run repo checks from the workspace root with `pnpm`.
- Core validation commands are:
  - `pnpm lint` for normal lint verification after code changes.
  - `pnpm lint:deps` for architectural dependency validation enforced by dependency-cruiser.
  - `pnpm lint:fix` when you need ESLint autofixes or formatting.
  - `pnpm deadcode` for repository-wide unused file, export, and dependency checks with Knip.
  - `pnpm typecheck` when TypeScript sources, signatures, or public types change.
  - `pnpm test` or `pnpm test:unit` for normal unit-test verification.
  - `pnpm test:eslint` only when changing ESLint policy or coverage, such as `eslint.config.mjs`, `eslint-rules.test.ts`, root lint scripts, or this lint-testing guidance.
- `pnpm build` when package runtime or published output changes.

## Release And Git Hygiene

- Release workflows are managed from the root with Changesets (`pnpm changeset`, `pnpm release:check`, `pnpm release:version`, `pnpm release:publish`).
- Commits must satisfy commitlint conventional commit rules.
- Husky and lint-staged are part of the expected workflow; do not bypass them unless explicitly requested.

## Licensing

- Keep licensing centralized with the root `LICENSE` file plus `"license": "MIT"` in the root and each publishable package manifest.
