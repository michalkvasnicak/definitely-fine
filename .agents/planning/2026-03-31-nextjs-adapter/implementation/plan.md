# Plan

1. Step 1 - Add core runtime scenario context primitives
   - Demo: code running inside `runWithRuntimeScenarioContext({ scenarioId: "scenario-a" }, ...)` can read `"scenario-a"` through `getRuntimeScenarioId()` across async boundaries, and the value is restored after the scope ends.
   - Expected wave: add the core async-storage module plus public core exports, then add focused async-scope and package-surface/type coverage with targeted verification.

2. Step 2 - Resolve runtime scenario ids per invocation
   - Demo: one `createRuntime()` instance can be reused in separate async scopes and follow the active request-scoped scenario when explicit `scenarioId` is absent.
   - Expected wave: make `RuntimeOptions.scenarioId` optional, resolve the effective scenario id inside wrapped calls, and adapt loader caching to work per scenario id.

3. Step 3 - Harden reused-runtime behavior with regressions
   - Demo: the core suite proves explicit-scenario precedence, no-context passthrough, and stable alternating-scenario behavior on a reused runtime.
   - Expected wave: add focused reused-runtime regression tests and any minimal cache or loader fixes they require.

4. Step 4 - Add Next.js route-handler adapter primitives
   - Demo: a wrapped route handler reads `x-definitely-fine-scenario-id` from request headers and establishes core-owned scenario context without mutating its inputs.
   - Expected wave: add the canonical header constant, request/header extraction helpers, the route-handler wrapper, and focused route-handler tests.

5. Step 5 - Add the Next.js server-action wrapper
   - Demo: a wrapped server action reads headers through `next/headers` and runs inside the same core scenario context mechanism.
   - Expected wave: implement the server-action wrapper and focused tests for present and missing headers.

6. Step 6 - Finalize package surface and adapter integration coverage
   - Demo: `@definitely-fine/nextjs` exposes the expected helpers and an integration-style test shows a reused runtime picking up request context through the adapter.
   - Expected wave: add package-surface/type assertions and one end-to-end style adapter integration test.

7. Step 7 - Run workspace verification and surface cleanup
   - Demo: `pnpm lint`, `pnpm typecheck`, `pnpm test`, and `pnpm build` pass with the new core and adapter behavior.
   - Expected wave: run the repo-standard checks, fix surfaced issues, and confirm manifests/exports still match repo conventions.
