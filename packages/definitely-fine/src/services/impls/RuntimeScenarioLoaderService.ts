import { RuntimeScenario } from "../../runtime-matcher.js";
import type { IRuntimeScenarioLoaderService } from "../interfaces/IRuntimeScenarioLoaderService.js";
import type { IRuntimeScenarioCacheService } from "../interfaces/IRuntimeScenarioCacheService.js";
import type { IScenarioStorageAdapter } from "../interfaces/IScenarioStorageAdapter.js";

type RuntimeScenarioLoaderServiceOptions = {
  /**
   * Adapter used to read persisted scenarios.
   */
  adapter: IScenarioStorageAdapter;
  /**
   * Cache service used to resolve loaded scenarios.
   */
  cacheService: IRuntimeScenarioCacheService;
  /**
   * Resolves the active runtime scenario id from ambient context.
   */
  resolveScenarioId: () => string | undefined;
};

/**
 * Default runtime scenario loader implementation.
 * @internal
 */
export class RuntimeScenarioLoaderService implements IRuntimeScenarioLoaderService {
  private readonly adapter: IScenarioStorageAdapter;

  private readonly cacheService: IRuntimeScenarioCacheService;

  private readonly resolveScenarioId: () => string | undefined;

  constructor(options: RuntimeScenarioLoaderServiceOptions) {
    this.adapter = options.adapter;
    this.cacheService = options.cacheService;
    this.resolveScenarioId = options.resolveScenarioId;
  }

  resolve(): RuntimeScenario | undefined {
    const scenarioId = this.resolveScenarioId();

    if (!scenarioId) {
      return undefined;
    }

    const cachedScenario = this.cacheService.get(scenarioId);

    if (cachedScenario) {
      return cachedScenario;
    }

    const runtimeScenario = new RuntimeScenario(
      scenarioId,
      this.adapter.loadScenario(scenarioId),
    );

    this.cacheService.set(scenarioId, runtimeScenario);

    return runtimeScenario;
  }
}
