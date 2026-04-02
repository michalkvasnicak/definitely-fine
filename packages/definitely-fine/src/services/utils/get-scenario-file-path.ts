import { join } from "node:path";

/**
 * Builds the persisted JSON file path for a scenario id.
 * @internal
 */
export function getScenarioFilePath(
  directory: string,
  scenarioId: string,
): string {
  return join(directory, `${scenarioId}.json`);
}
