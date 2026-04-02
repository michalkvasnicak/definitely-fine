import type { SerializedScenario } from "../../types.js";

/**
 * Storage contract for loading, saving, and deleting persisted scenarios.
 * @public
 */
export interface IScenarioStorageAdapter {
  saveScenario(scenario: SerializedScenario): Promise<void>;
  loadScenario(scenarioId: string): SerializedScenario | undefined;
  deleteScenario(scenarioId: string): Promise<void>;
  describeScenarioLocation?(scenarioId: string): string;
}
