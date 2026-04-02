import type { IScenarioStorageAdapter } from "./services/interfaces/IScenarioStorageAdapter.js";
import { RuntimeScenario } from "./runtime-matcher.js";
import type {
  ErrorFactoryRegistry,
  RuntimeCacheOptions,
  SerializedRule,
  SerializedScenario,
  SerializedTarget,
  SutContract,
} from "./types.js";

type RuntimeLoadOptions<TContract extends SutContract> = {
  /**
   * Adapter used to read persisted scenarios.
   */
  adapter: IScenarioStorageAdapter;
  /**
   * Cache policy for previously loaded scenario documents.
   */
  cache: RuntimeCacheOptions;
  /**
   * Registered error factories used to validate throw-factory actions.
   */
  errorFactories?: ErrorFactoryRegistry<TContract>;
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

class ScenarioSerializationError extends Error {
  constructor(message: string, options?: ErrorOptions) {
    super(message, options);
    this.name = "ScenarioSerializationError";
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

function isValidIsoTimestamp(value: unknown): value is string {
  if (typeof value !== "string") {
    return false;
  }

  const parsed = new Date(value);

  return !Number.isNaN(parsed.valueOf()) && parsed.toISOString() === value;
}

function isSerializedTarget(value: unknown): value is SerializedTarget {
  if (!isRecord(value) || typeof value.kind !== "string") {
    return false;
  }

  if (value.kind === "function") {
    return typeof value.function === "string";
  }

  if (value.kind === "service-method") {
    return (
      typeof value.service === "string" && typeof value.method === "string"
    );
  }

  return false;
}

function isSerializedAction(value: unknown): value is SerializedRule["action"] {
  if (!isRecord(value) || typeof value.kind !== "string") {
    return false;
  }

  if (value.kind === "return") {
    return "value" in value;
  }

  if (value.kind === "throw-message") {
    return typeof value.message === "string";
  }

  if (value.kind === "throw-factory") {
    return typeof value.factory === "string";
  }

  return false;
}

function isSerializedRule(value: unknown): value is SerializedRule {
  return (
    isRecord(value) &&
    typeof value.callNumber === "number" &&
    Number.isInteger(value.callNumber) &&
    value.callNumber > 0 &&
    isSerializedTarget(value.target) &&
    isSerializedAction(value.action)
  );
}

function isSerializedScenario(value: unknown): value is SerializedScenario {
  return (
    isRecord(value) &&
    typeof value.id === "string" &&
    value.version === 1 &&
    isValidIsoTimestamp(value.createdAt) &&
    Array.isArray(value.rules) &&
    value.rules.every((rule) => isSerializedRule(rule))
  );
}

function validatePersistedScenario(
  value: unknown,
  expectedScenarioId: string,
  scenarioFilePath: string,
): SerializedScenario {
  if (!isSerializedScenario(value) || value.id !== expectedScenarioId) {
    throw new ScenarioSerializationError(
      `Invalid persisted scenario data in ${scenarioFilePath}.`,
    );
  }

  return value;
}

function describeScenarioLocation(
  adapter: IScenarioStorageAdapter,
  scenarioId: string,
): string {
  return (
    adapter.describeScenarioLocation?.(scenarioId) ?? `scenario ${scenarioId}`
  );
}

function allowsOmittedFactoryInput(factory: {
  /**
   * Declared parameter count on the error factory function.
   */
  length: number;
}): boolean {
  return factory.length === 0;
}

function hasFactoryName<TContract extends SutContract>(
  errorFactories: ErrorFactoryRegistry<TContract>,
  factoryName: string,
): factoryName is keyof ErrorFactoryRegistry<TContract> & string {
  return factoryName in errorFactories;
}

function validatePersistedFactoryRuleInputs<TContract extends SutContract>(
  scenario: SerializedScenario | undefined,
  errorFactories: ErrorFactoryRegistry<TContract> | undefined,
  scenarioFilePath: string,
): void {
  if (!scenario || !errorFactories) {
    return;
  }

  for (const rule of scenario.rules) {
    if (rule.action.kind !== "throw-factory" || "input" in rule.action) {
      continue;
    }

    if (!hasFactoryName(errorFactories, rule.action.factory)) {
      continue;
    }

    const factory = errorFactories[rule.action.factory];

    if (typeof factory !== "function") {
      continue;
    }

    if (!allowsOmittedFactoryInput(factory)) {
      throw new ScenarioSerializationError(
        `Invalid persisted scenario data in ${scenarioFilePath}.`,
      );
    }
  }
}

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
export function createRuntimeScenarioLoader<TContract extends SutContract>(
  options: RuntimeLoadOptions<TContract>,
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

    const scenarioFilePath = describeScenarioLocation(
      options.adapter,
      scenarioId,
    );
    const loadedScenario = options.adapter.loadScenario(scenarioId);
    const scenario =
      loadedScenario === undefined
        ? undefined
        : validatePersistedScenario(
            loadedScenario,
            scenarioId,
            scenarioFilePath,
          );

    validatePersistedFactoryRuleInputs(
      scenario,
      options.errorFactories,
      scenarioFilePath,
    );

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
