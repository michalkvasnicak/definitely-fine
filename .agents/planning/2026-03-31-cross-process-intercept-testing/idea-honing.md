# Idea Honing

## Question 1

How will the system under test identify interceptable targets at runtime: do you expect users to wrap functions/methods explicitly with this library, or do you want the library to provide a lower-level runtime matcher that your own instrumentation can call with `service`, `method`, or `function` names?

## Answer 1

Final decision: explicit wrapping. Users will wrap service methods and functions with this library.

## Question 2

For wrapped service methods, what should the runtime API wrap exactly: standalone functions plus a helper for naming them as service methods, or whole service objects/classes where the library derives method wrappers from the object shape?

## Answer 2

Final decision: support both individual method wrapping with explicit service naming and whole-service object wrapping.

## Question 3

When multiple intercept rules could apply to the same target, what matching model do you want: exactly one rule per target+call-number combination with later definitions rejected, or allow later builder calls to overwrite earlier ones?

## Answer 3

Final decision: reject duplicates as an error.

## Question 4

Should call numbers be counted per scenario and target name across the whole process, even if the same wrapped function exists on multiple object instances, or do you need per-instance call counting?

## Answer 4

Final decision: count per scenario and target name across the whole process.

## Question 5

If a builder configuration is type-valid at compile time but the runtime setup is wrong, for example a missing error factory registration for a configured factory name, should the wrapper throw a runtime configuration error or silently fall through to the original implementation?

## Answer 5

Final decision: throw a runtime configuration error.

## Question 6

How should the system under test learn which scenario id to use at runtime: do you want the wrappers configured with a scenario id explicitly, resolved from an environment variable, or looked up through a pluggable scenario-id provider?

## Answer 6

Final decision: explicit scenario id passed into runtime setup.

## Question 7

When a scenario is disposed and the JSON file is removed, should already-initialized runtimes keep using any cached copy until restarted, or should each intercepted call re-check the filesystem so disposal takes effect immediately?

## Answer 7

Final decision: configurable cache policy.

## Question 8

Should the library support intercepting both synchronous and asynchronous functions/methods, with `returns(...)` typed to the resolved value for async calls and the direct value for sync calls?

## Answer 8

Final decision: support both synchronous and asynchronous functions/methods. `returns(...)` should accept the direct value for sync targets and the resolved value for async targets.

## Question 9

Do you want matching to be based only on target identity plus call number, or should the first version also support argument-based matching or predicates?

## Answer 9

Final decision: matching in the first version should be based only on target identity plus call number.

## Completion Check

Requirements clarified so far:

- Users explicitly wrap functions and service methods.
- The runtime API should support both individual method wrapping and whole-service wrapping.
- Duplicate rules for the same target and call number are rejected.
- Call counts are tracked per scenario and target name across the whole process.
- Missing or disposed scenarios fall through silently.
- Missing runtime error-factory registrations throw configuration errors.
- Scenario ids are passed explicitly into runtime setup.
- Runtime cache policy is configurable.
- Both sync and async targets are supported.
- Matching is only by target identity plus call number in the first version.

Open option offered to the user: return to research if any of these choices raise new design questions.
