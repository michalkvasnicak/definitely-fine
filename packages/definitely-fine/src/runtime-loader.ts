import { readFileSync } from "node:fs";
import { join } from "node:path";

import type {
  ErrorFactoryRegistry,
  RuntimeCacheOptions,
  SerializedRule,
  SerializedScenario,
  SerializedTarget,
  SutContract,
} from "./types.js";

type RuntimeLoadOptions<TContract extends SutContract> = {
  directory: string;
  cache: RuntimeCacheOptions;
  errorFactories?: ErrorFactoryRegistry<TContract>;
};

type RuntimeScenarioCacheEntry = {
  loadedAt: number;
  scenario: SerializedScenario | undefined;
};

class ScenarioSerializationError extends Error {
  constructor(message: string, options?: ErrorOptions) {
    super(message, options);
    this.name = "ScenarioSerializationError";
  }
}

export function getScenarioFilePath(
  directory: string,
  scenarioId: string,
): string {
  return join(directory, `${scenarioId}.json`);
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

function loadPersistedScenario(
  directory: string,
  scenarioId: string,
): SerializedScenario | undefined {
  const scenarioFilePath = getScenarioFilePath(directory, scenarioId);

  let serializedScenarioText: string;

  try {
    serializedScenarioText = readFileSync(scenarioFilePath, "utf8");
  } catch (error) {
    if (isRecord(error) && "code" in error && error.code === "ENOENT") {
      return undefined;
    }

    throw error;
  }

  try {
    return validatePersistedScenario(
      JSON.parse(serializedScenarioText),
      scenarioId,
      scenarioFilePath,
    );
  } catch (error) {
    if (error instanceof ScenarioSerializationError) {
      throw error;
    }

    throw new ScenarioSerializationError(
      `Invalid persisted scenario data in ${scenarioFilePath}.`,
      { cause: error },
    );
  }
}

function allowsOmittedFactoryInput(factory: { length: number }): boolean {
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

export function createRuntimeScenarioLoader<TContract extends SutContract>(
  options: RuntimeLoadOptions<TContract>,
): (scenarioId: string | undefined) => SerializedScenario | undefined {
  const cacheEntries = new Map<string, RuntimeScenarioCacheEntry>();

  return function loadRuntimeScenario(
    scenarioId: string | undefined,
  ): SerializedScenario | undefined {
    if (!scenarioId) {
      return undefined;
    }

    const cacheEntry = cacheEntries.get(scenarioId);

    if (cacheEntry && isRuntimeScenarioCacheFresh(cacheEntry, options.cache)) {
      return cacheEntry.scenario;
    }

    const scenarioFilePath = getScenarioFilePath(options.directory, scenarioId);
    const scenario = loadPersistedScenario(options.directory, scenarioId);

    validatePersistedFactoryRuleInputs(
      scenario,
      options.errorFactories,
      scenarioFilePath,
    );

    cacheEntries.set(scenarioId, { loadedAt: Date.now(), scenario });

    return scenario;
  };
}
