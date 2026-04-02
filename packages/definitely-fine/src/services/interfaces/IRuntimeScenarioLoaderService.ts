import { type RuntimeScenario } from "../../runtime-matcher.js";

/**
 * Internal contract for loading runtime scenarios.
 * @internal
 */
export interface IRuntimeScenarioLoaderService {
  /**
   * Resolves runtime state for the active scenario id.
   */
  resolve(): RuntimeScenario | undefined;
}
