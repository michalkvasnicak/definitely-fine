import { join } from "node:path";

import { createRuntime, getRuntimeScenarioId } from "definitely-fine";

export type DemoContract = {
  services: {
    counter: {
      incrementApi(): number;
      incrementAction(): number;
    };
  };
  functions: Record<string, never>;
  errors: Record<string, never>;
};

export type CounterResult = {
  activeScenarioId: string | null;
  value: number;
};

export const demoScenarioDirectory = join(process.cwd(), "scenarios");

const defaultCounterKey = "__default__";
const apiCounterValues = new Map<string, number>();
const actionCounterValues = new Map<string, number>();

const runtime = createRuntime<DemoContract>({
  directory: demoScenarioDirectory,
});

const counterService = runtime.wrapSyncService("counter", {
  incrementApi(): number {
    const counterKey = getRuntimeScenarioId() ?? defaultCounterKey;
    const nextValue = (apiCounterValues.get(counterKey) ?? 0) + 1;

    apiCounterValues.set(counterKey, nextValue);

    return nextValue;
  },
  incrementAction(): number {
    const counterKey = getRuntimeScenarioId() ?? defaultCounterKey;
    const nextValue = (actionCounterValues.get(counterKey) ?? 0) + 1;

    actionCounterValues.set(counterKey, nextValue);

    return nextValue;
  },
});

function createCounterResult(value: number): CounterResult {
  return {
    activeScenarioId: getRuntimeScenarioId() ?? null,
    value,
  };
}

export function incrementApiCounter(): CounterResult {
  return createCounterResult(counterService.incrementApi());
}

export function incrementActionCounter(): CounterResult {
  return createCounterResult(counterService.incrementAction());
}
