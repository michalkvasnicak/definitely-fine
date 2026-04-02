import { join } from "node:path";

export function getScenarioFilePath(
  directory: string,
  scenarioId: string,
): string {
  return join(directory, `${scenarioId}.json`);
}
