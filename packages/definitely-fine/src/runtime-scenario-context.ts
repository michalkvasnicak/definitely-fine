import { AsyncLocalStorage } from "node:async_hooks";

import type { RuntimeScenarioContext } from "./types.js";

const runtimeScenarioContextStorage =
  new AsyncLocalStorage<RuntimeScenarioContext>();

/**
 * Runs a callback inside a request-scoped runtime scenario context.
 * @public
 *
 * @example
 * ```ts
 * runWithRuntimeScenarioContext({ scenarioId: "checkout" }, () => {
 *   return getRuntimeScenarioId();
 * });
 * ```
 */
export function runWithRuntimeScenarioContext<TResult>(
  context: RuntimeScenarioContext,
  callback: () => TResult,
): TResult {
  return runtimeScenarioContextStorage.run(context, callback);
}

/**
 * Returns the active runtime scenario id for the current async scope.
 * @public
 *
 * @example
 * ```ts
 * const scenarioId = getRuntimeScenarioId();
 * ```
 */
export function getRuntimeScenarioId(): string | undefined {
  return runtimeScenarioContextStorage.getStore()?.scenarioId;
}
