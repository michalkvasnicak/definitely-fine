import type {
  SerializedRule,
  SerializedScenario,
  SerializedTarget,
} from "./types.js";

type RuntimeTargetCounters = Map<string, Map<string, number>>;
export type RuntimeTargetCounterScope = {
  readonly counterScope: symbol;
};

export type RuntimeRuleMatch = {
  callNumber: number;
  rule: SerializedRule | undefined;
};

type RuntimeRuleMatchOptions = {
  counterScope: RuntimeTargetCounterScope;
  scenarioId: string;
  scenario: SerializedScenario;
  target: SerializedTarget;
};

const runtimeTargetCounters = new Map<
  RuntimeTargetCounterScope,
  RuntimeTargetCounters
>();

export function createRuntimeTargetCounterScope(): RuntimeTargetCounterScope {
  return { counterScope: Symbol("runtime-target-counter-scope") };
}

function getTargetKey(target: SerializedTarget): string {
  if (target.kind === "function") {
    return `function:${target.function}`;
  }

  return `service:${target.service}:${target.method}`;
}

function isSameTarget(
  left: SerializedTarget,
  right: SerializedTarget,
): boolean {
  if (left.kind !== right.kind) {
    return false;
  }

  if (left.kind === "function" && right.kind === "function") {
    return left.function === right.function;
  }

  if (left.kind === "service-method" && right.kind === "service-method") {
    return left.service === right.service && left.method === right.method;
  }

  return false;
}

function getRuntimeTargetCounters(
  counterScope: RuntimeTargetCounterScope,
): RuntimeTargetCounters {
  const existingCounters = runtimeTargetCounters.get(counterScope);

  if (existingCounters) {
    return existingCounters;
  }

  const createdCounters: RuntimeTargetCounters = new Map();

  runtimeTargetCounters.set(counterScope, createdCounters);

  return createdCounters;
}

function getScenarioTargetCounters(
  counterScope: RuntimeTargetCounterScope,
  scenarioId: string,
): Map<string, number> {
  const runtimeCounters = getRuntimeTargetCounters(counterScope);
  const existingCounters = runtimeCounters.get(scenarioId);

  if (existingCounters) {
    return existingCounters;
  }

  const createdCounters = new Map<string, number>();

  runtimeCounters.set(scenarioId, createdCounters);

  return createdCounters;
}

function incrementTargetCounter(
  counterScope: RuntimeTargetCounterScope,
  scenarioId: string,
  target: SerializedTarget,
): number {
  const scenarioCounters = getScenarioTargetCounters(counterScope, scenarioId);
  const targetKey = getTargetKey(target);
  const nextCallNumber = (scenarioCounters.get(targetKey) ?? 0) + 1;

  scenarioCounters.set(targetKey, nextCallNumber);

  return nextCallNumber;
}

export function hasScenarioRuleForTarget(
  scenario: SerializedScenario | undefined,
  target: SerializedTarget,
): boolean {
  if (!scenario) {
    return false;
  }

  return scenario.rules.some((rule) => isSameTarget(rule.target, target));
}

export function resolveRuntimeRuleMatch(
  options: RuntimeRuleMatchOptions,
): RuntimeRuleMatch {
  const callNumber = incrementTargetCounter(
    options.counterScope,
    options.scenarioId,
    options.target,
  );
  const rule = options.scenario.rules.find((candidate) => {
    return (
      candidate.callNumber === callNumber &&
      isSameTarget(candidate.target, options.target)
    );
  });

  return { callNumber, rule };
}

export function resetRuntimeTargetCounters(): void {
  runtimeTargetCounters.clear();
}
