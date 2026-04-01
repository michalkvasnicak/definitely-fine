# Default Path Inference Research

## Objective

Define a concrete, repo-informed strategy for the built-in file adapter to infer the standardized default cache directory:

`node_modules/.cache/definitely-fine/scenarios`

## Packaging Facts

Relevant files:

- `packages/definitely-fine/package.json`
- `packages/definitely-fine/src/__tests__/package-surface.test.ts`

Observed facts:

- The package is ESM-only.
- The published entrypoint is `./dist/index.js`.
- Runtime consumers import the package through its installed package name.
- The package-surface test already verifies importing the built package as `definitely-fine`.

Implication:

- In a published install, module-local path inference can anchor from the physical location of the package entrypoint file.
- The most robust source of truth is the current module file location, not assumptions about the caller's working directory.

## Workspace Caveat

Observed in this repo:

- There is no direct `node_modules/definitely-fine` entry at the repo root.
- This workspace uses pnpm, which stores installed packages under `.pnpm` layouts.

Implication:

- The built-in adapter should not assume a flat `node_modules/<package>` directory structure.
- Instead, it should start from the resolved module file location at runtime and walk upward until it finds the containing `node_modules` directory.

## Recommended Inference Strategy

1. Start from the current package module file location.
2. Resolve the physical filesystem path of that module location.
3. Walk parent directories upward until the nearest `node_modules` segment is found.
4. Construct:

   `node_modules/.cache/definitely-fine/scenarios`

5. Use that directory as the default storage root.
6. If no containing `node_modules` directory can be found, fail fast with a clear configuration error.

```mermaid
flowchart TD
  A[Current package module file] --> B[Resolve physical path]
  B --> C[Walk upward through parents]
  C --> D{found node_modules}
  D -- yes --> E[append .cache/definitely-fine/scenarios]
  D -- no --> F[throw clear inference error]
```

## Why This Fits The Requirement

- It standardizes one exact default cache path.
- It works from the installed package location rather than the caller's cwd.
- It matches the user requirement that tests and the system under test should be able to reach the same shared scenario storage when they resolve the same installed package location.
- It remains compatible with pnpm-style installs where the physical package path may include additional nesting before the relevant `node_modules` directory.

## Error Handling Expectations

The built-in adapter should fail fast when:

- the installed package location cannot be resolved to a physical path
- no containing `node_modules` directory can be found
- the inferred cache directory cannot be created or written

Error messages should clearly explain:

- what path inference was attempting to do
- which base path was used
- why the user should provide a custom file adapter or custom adapter through runtime options if inference is unsuitable

## Risks

- Some local development flows may execute source files directly from the workspace instead of the installed package output. In that case, there may be no meaningful containing `node_modules` ancestor.
- Symlinked package managers may require resolving to a real path before walking parent directories.
- If the package is bundled into another artifact rather than loaded from disk as a normal installed Node package, automatic inference may fail and should surface the clear error rather than guess.

## Alternative Approaches Considered

### Use The Process Working Directory

Rejected because the working directory may differ between the test runner and the system under test.

### Use The Existing Explicit `directory` Option As The Only Default Mechanism

Rejected because the requirement is to infer the default path automatically.

### Fall Back To A Temporary Directory

Rejected because the requirement is to fail fast instead of silently choosing a different location.

## Sources

- Local source: `packages/definitely-fine/package.json`
- Local tests: `packages/definitely-fine/src/__tests__/package-surface.test.ts`
- Local workspace inspection of `node_modules` layout during this planning session
