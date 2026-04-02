import type {
  SerializedRule,
  SerializedScenario,
  SerializedTarget,
} from "./types.js";

type RuntimeTargetCounters = Map<string, number>;

/**
 * Internal result for matching a runtime target against scenario rules.
 * @internal
 */
export type RuntimeRuleMatch = {
  /**
   * Incremented call number for the matched target.
   */
  callNumber: number;
  /**
   * Scenario rule that applies to the current call, if any.
   */
  rule: SerializedRule | undefined;
};

type RuntimeRuleMatchOptions = {
  /**
   * Persisted scenario document containing candidate rules.
   */
  scenario: SerializedScenario;
  /**
   * Function or service-method target being matched.
   */
  target: SerializedTarget;
};

type RuntimeRuleResolutionOptions = RuntimeRuleMatchOptions & {
  /**
   * Per-target call counters held by the runtime scenario state.
   */
  targetCounters: RuntimeTargetCounters;
};

/**
 * Reusable runtime scenario state bound to a single scenario id.
 * @internal
 */
export class RuntimeScenario {
  /**
   * Stable identifier for the runtime scenario state.
   */
  readonly id: string;

  #scenario: SerializedScenario | undefined;
  #targetCounters: RuntimeTargetCounters = new Map();

  constructor(scenarioId: string, scenario: SerializedScenario | undefined) {
    this.id = scenarioId;
    this.#scenario = scenario;
  }

  /**
   * Replaces the currently loaded persisted scenario document.
   * @internal
   */
  setSerializedScenario(scenario: SerializedScenario | undefined): void {
    this.#scenario = scenario;
  }

  /**
   * Resolves the next matching rule for a target call, if this scenario has any.
   * @internal
   */
  resolveRuleMatch(target: SerializedTarget): RuntimeRuleMatch | undefined {
    if (!this.#scenario || !hasScenarioRuleForTarget(this.#scenario, target)) {
      return undefined;
    }

    return resolveRuntimeRuleMatch({
      scenario: this.#scenario,
      target,
      targetCounters: this.#targetCounters,
    });
  }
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

function incrementTargetCounter(
  targetCounters: RuntimeTargetCounters,
  target: SerializedTarget,
): number {
  const targetKey = getTargetKey(target);
  const nextCallNumber = (targetCounters.get(targetKey) ?? 0) + 1;

  targetCounters.set(targetKey, nextCallNumber);

  return nextCallNumber;
}

/**
 * Checks whether a scenario contains any rule for a target.
 * @internal
 */
export function hasScenarioRuleForTarget(
  scenario: SerializedScenario | undefined,
  target: SerializedTarget,
): boolean {
  if (!scenario) {
    return false;
  }

  return scenario.rules.some((rule) => isSameTarget(rule.target, target));
}

/**
 * Resolves the next matching rule for a target call.
 * @internal
 */
function resolveRuntimeRuleMatch(
  options: RuntimeRuleResolutionOptions,
): RuntimeRuleMatch {
  const callNumber = incrementTargetCounter(
    options.targetCounters,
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
