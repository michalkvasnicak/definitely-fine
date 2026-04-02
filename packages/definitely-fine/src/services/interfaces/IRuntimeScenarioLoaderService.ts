import { type RuntimeScenario } from "../../runtime-matcher.js";

/**
 * Internal contract for loading runtime scenarios.
 * @internal
 */
export interface IRuntimeScenarioLoaderService {
  /**
   * Loads runtime state for an active scenario id.
   */
  load(scenarioId: string | undefined): RuntimeScenario | undefined;
}
