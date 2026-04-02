import { RuntimeScenario } from "./runtime-matcher.js";
import type { IRuntimeScenarioCacheService } from "./services/interfaces/IRuntimeScenarioCacheService.js";
import type { IScenarioStorageAdapter } from "./services/interfaces/IScenarioStorageAdapter.js";

type RuntimeLoadOptions = {
  /**
   * Adapter used to read persisted scenarios.
   */
  adapter: IScenarioStorageAdapter;
  /**
   * Cache service used to resolve loaded scenarios.
   */
  cacheService: IRuntimeScenarioCacheService;
};

/**
 * Creates the internal scenario loader used by runtime wrappers.
 * @internal
 */
export function createRuntimeScenarioLoader(
  options: RuntimeLoadOptions,
): (scenarioId: string | undefined) => RuntimeScenario | undefined {
  return function loadRuntimeScenario(
    scenarioId: string | undefined,
  ): RuntimeScenario | undefined {
    if (!scenarioId) {
      return undefined;
    }

    const cachedScenario = options.cacheService.get(scenarioId);

    if (cachedScenario) {
      return cachedScenario;
    }

    const runtimeScenario = new RuntimeScenario(
      scenarioId,
      options.adapter.loadScenario(scenarioId),
    );

    options.cacheService.set(scenarioId, runtimeScenario);

    return runtimeScenario;
  };
}
