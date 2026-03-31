# Plan

1. Step 1 - Scaffold the package and core public types
   - Demo: a new workspace package builds as an ESM entrypoint, exports the foundational contract and serialized scenario types, and can be imported in a smoke test with initial type assertions.
   - Expected wave: scaffold the package manifest/tsconfig/entrypoint, define and export the shared public types plus stable placeholder APIs, then add focused smoke and typecheck coverage for the exported surface.
2. Step 2 - Implement scenario creation, ids, and JSON persistence
   - Demo: a test creates a scenario, saves `{scenarioId}.json`, inspects the serialized payload, and disposes it idempotently.
   - Expected wave: add scenario id generation and directory persistence, implement `save()` / `dispose()` behavior, then cover happy-path persistence and invalid persisted-data rejection.
3. Step 3 - Add typed builder chains for functions and service methods
   - Demo: a consumer defines typed function and service interception rules, and duplicate `target + callNumber` definitions are rejected immediately.
   - Expected wave: implement the typed builder chain surface, enforce duplicate-rule rejection, then add compile-time and runtime coverage for valid and invalid rule definitions.
4. Step 4 - Add runtime loading, disable switch, and cache policies
   - Demo: an enabled runtime loads scenarios with the configured cache policy, while a disabled runtime behaves as a transparent bypass.
   - Expected wave: add `createRuntime` options and loader behavior, implement `cache-forever` / `ttl` policies plus missing-file fallthrough, then cover cache and bypass behavior in tests.
5. Step 5 - Implement typed function wrapping and interception execution
   - Demo: a wrapped standalone function intercepts only the configured nth call and otherwise falls through to the original implementation.
   - Expected wave: add typed function wrapping and per-target counters, implement `return` and `throw-message` execution, then verify sync, async, and fallthrough behavior end to end.
6. Step 6 - Implement typed service-method and whole-service wrapping
   - Demo: a wrapped service method or whole service object intercepts configured calls while preserving normal behavior for unmatched paths.
   - Expected wave: add typed `wrapServiceMethod` and `wrapService` APIs, reuse the matcher and shared counters, then verify compile-time constraints and runtime interception for methods and whole services.
7. Step 7 - Add error-factory execution and runtime configuration errors
   - Demo: configured factory-based throws produce the expected custom `Error`, and missing runtime registrations fail with a dedicated configuration error.
   - Expected wave: implement `throw-factory` execution through the runtime registry, add runtime configuration errors, then cover typed factory usage and misconfiguration paths.
8. Step 8 - Add integration coverage, disposal behavior, and packaging verification
   - Demo: the package passes end-to-end builder/runtime integration tests and the repo-standard `pnpm test`, `pnpm typecheck`, and `pnpm build` checks.
   - Expected wave: add cross-process style integration coverage, verify disposal behavior under cache reload conditions and disabled mode, then run final package and workspace verification.
