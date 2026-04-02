import { RuntimeScenario } from "../../runtime-matcher.js";
import type { IRuntimeScenarioCacheService } from "../interfaces/IRuntimeScenarioCacheService.js";

const DEFAULT_RUNTIME_SCENARIO_CACHE_TTL_MS = 60_000;

/**
 * Cache retention configuration for loaded runtime scenarios.
 * @public
 */
export type RuntimeCacheOptions = {
  /**
   * Inactivity window before a cached scenario is evicted.
   */
  ttlMs?: number;
};

type RuntimeScenarioCacheEntry = {
  /**
   * Reusable runtime scenario state for the cached id.
   */
  runtimeScenario: RuntimeScenario;
  /**
   * Timer that evicts the entry after a period of inactivity.
   */
  evictionTimer: ReturnType<typeof setTimeout>;
};

function scheduleEntryEviction(
  cacheEntries: Map<string, RuntimeScenarioCacheEntry>,
  scenarioId: string,
  ttlMs: number,
): ReturnType<typeof setTimeout> {
  const evictionTimer = setTimeout(() => {
    cacheEntries.delete(scenarioId);
  }, ttlMs);

  evictionTimer.unref?.();

  return evictionTimer;
}

/**
 * Default runtime scenario cache with inactivity-based eviction.
 * @internal
 */
export class RuntimeScenarioCacheService implements IRuntimeScenarioCacheService {
  private readonly ttlMs: number;

  private readonly cacheEntries = new Map<string, RuntimeScenarioCacheEntry>();

  constructor(options: RuntimeCacheOptions = {}) {
    this.ttlMs = options.ttlMs ?? DEFAULT_RUNTIME_SCENARIO_CACHE_TTL_MS;
  }

  has(scenarioId: string): boolean {
    return this.cacheEntries.has(scenarioId);
  }

  get(scenarioId: string): RuntimeScenario | undefined {
    const cacheEntry = this.cacheEntries.get(scenarioId);

    if (cacheEntry) {
      clearTimeout(cacheEntry.evictionTimer);
      cacheEntry.evictionTimer = scheduleEntryEviction(
        this.cacheEntries,
        scenarioId,
        this.ttlMs,
      );

      return cacheEntry.runtimeScenario;
    }

    return undefined;
  }

  set(scenarioId: string, runtimeScenario: RuntimeScenario): void {
    const cacheEntry = this.cacheEntries.get(scenarioId);

    if (cacheEntry) {
      clearTimeout(cacheEntry.evictionTimer);
    }

    this.cacheEntries.set(scenarioId, {
      runtimeScenario,
      evictionTimer: scheduleEntryEviction(
        this.cacheEntries,
        scenarioId,
        this.ttlMs,
      ),
    });
  }
}
