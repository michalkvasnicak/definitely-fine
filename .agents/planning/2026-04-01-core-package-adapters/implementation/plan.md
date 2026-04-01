# Plan

1. Step 1 - Introduce public adapter types and resolution utilities
   - Demo: `definitely-fine` accepts adapter-shaped scenario/runtime options while existing `directory` usage and runtime behavior remain unchanged.
   - Expected wave: add the public adapter contract and option-shape coverage, then add internal adapter-resolution helpers that choose explicit adapter inputs without yet moving persistence logic.

2. Step 2 - Implement the built-in file adapter
   - Demo: a built-in file adapter can use an explicit directory or infer the default `.cache/definitely-fine/scenarios` path near the installed package.
   - Expected wave: add the file-adapter module, explicit-directory behavior, inferred-path logic, and focused failure coverage.

3. Step 3 - Move runtime loading onto the adapter boundary
   - Demo: `createRuntime(...)` loads scenarios through either the default file adapter or a custom adapter while preserving current cache and wrapper behavior.
   - Expected wave: refactor the runtime loader, keep existing persistence tests green, and add focused custom-adapter runtime coverage.

4. Step 4 - Move scenario save and dispose onto the adapter boundary
   - Demo: `createScenario(...)` save and dispose now persist through either the default file adapter or a custom adapter with unchanged serialized payloads.
   - Expected wave: refactor scenario persistence, keep default-file tests green, and add focused custom-adapter save and delete coverage.

5. Step 5 - Export and document the adapter surface
   - Demo: users can import the built-in file adapter and adapter contract directly from `definitely-fine`, with examples showing default and custom storage flows.
   - Expected wave: export the public surface intentionally, add TSDoc/examples, and update surface/type tests for the documented extension path.

6. Step 6 - Lock in integration coverage
   - Demo: the test suite proves both default file-backed and custom adapter save/load/dispose flows end to end without regressing existing runtime behavior.
   - Expected wave: consolidate final default/custom adapter integration coverage and rerun the relevant package verification slice.
