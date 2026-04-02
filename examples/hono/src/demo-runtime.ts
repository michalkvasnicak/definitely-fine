import { createRuntime, getRuntimeScenarioId } from "definitely-fine";

export type DemoContract = {
  services: {
    counter: {
      incrementPrimary(): number;
      incrementSecondary(): number;
    };
  };
  functions: Record<string, never>;
  errors: Record<string, never>;
};

export type CounterResult = {
  activeScenarioId: string | null;
  value: number;
};

const defaultCounterKey = "__default__";
const primaryCounterValues = new Map<string, number>();
const secondaryCounterValues = new Map<string, number>();

const runtime = createRuntime<DemoContract>();

const counterService = runtime.wrapSyncService("counter", {
  incrementPrimary(): number {
    const counterKey = getRuntimeScenarioId() ?? defaultCounterKey;
    const nextValue = (primaryCounterValues.get(counterKey) ?? 0) + 1;

    primaryCounterValues.set(counterKey, nextValue);

    return nextValue;
  },
  incrementSecondary(): number {
    const counterKey = getRuntimeScenarioId() ?? defaultCounterKey;
    const nextValue = (secondaryCounterValues.get(counterKey) ?? 0) + 1;

    secondaryCounterValues.set(counterKey, nextValue);

    return nextValue;
  },
});

function createCounterResult(value: number): CounterResult {
  return {
    activeScenarioId: getRuntimeScenarioId() ?? null,
    value,
  };
}

export function incrementPrimaryCounter(): CounterResult {
  return createCounterResult(counterService.incrementPrimary());
}

export function incrementSecondaryCounter(): CounterResult {
  return createCounterResult(counterService.incrementSecondary());
}
