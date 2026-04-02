import type { IScenarioStorageAdapter } from "./services/interfaces/IScenarioStorageAdapter.js";
import { RuntimeScenario } from "./runtime-matcher.js";
import type { RuntimeCacheOptions } from "./types.js";

type RuntimeLoadOptions = {
  /**
   * Adapter used to read persisted scenarios.
   */
  adapter: IScenarioStorageAdapter;
  /**
   * Cache policy for previously loaded scenario documents.
   */
  cache: RuntimeCacheOptions;
};

type RuntimeScenarioCacheEntry = {
  /**
   * Timestamp when this scenario was loaded into the cache.
   */
  loadedAt: number;
  /**
   * Reusable runtime scenario state for the cached id.
   */
  runtimeScenario: RuntimeScenario;
};

function isRuntimeScenarioCacheFresh(
  cacheEntry: RuntimeScenarioCacheEntry,
  cacheOptions: RuntimeCacheOptions,
): boolean {
  if (cacheOptions.policy === "cache-forever") {
    return true;
  }

  return Date.now() - cacheEntry.loadedAt < cacheOptions.ttlMs;
}

/**
 * Creates the internal scenario loader used by runtime wrappers.
 * @internal
 */
export function createRuntimeScenarioLoader(
  options: RuntimeLoadOptions,
): (scenarioId: string | undefined) => RuntimeScenario | undefined {
  const cacheEntries = new Map<string, RuntimeScenarioCacheEntry>();

  return function loadRuntimeScenario(
    scenarioId: string | undefined,
  ): RuntimeScenario | undefined {
    if (!scenarioId) {
      return undefined;
    }

    const cacheEntry = cacheEntries.get(scenarioId);

    if (cacheEntry && isRuntimeScenarioCacheFresh(cacheEntry, options.cache)) {
      return cacheEntry.runtimeScenario;
    }

    const scenario = options.adapter.loadScenario(scenarioId);

    const runtimeScenario =
      cacheEntry?.runtimeScenario ?? new RuntimeScenario(scenarioId, scenario);

    runtimeScenario.setSerializedScenario(scenario);

    cacheEntries.set(scenarioId, {
      loadedAt: Date.now(),
      runtimeScenario,
    });

    return runtimeScenario;
  };
}
