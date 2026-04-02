import { type RuntimeScenario } from "../../runtime-matcher.js";

/**
 * Internal cache contract for loaded runtime scenarios.
 * @internal
 */
export interface IRuntimeScenarioCacheService {
  /**
   * Checks whether a scenario id is currently cached.
   */
  has(scenarioId: string): boolean;
  /**
   * Returns cached runtime state for a scenario id.
   */
  get(scenarioId: string): RuntimeScenario | undefined;
  /**
   * Stores runtime state for a scenario id.
   */
  set(scenarioId: string, runtimeScenario: RuntimeScenario): void;
}
