import { assertType, describe, it } from "vitest";

import type {
  ContractErrorFactoryArguments,
  FileScenarioAdapterOptions,
  ScenarioAdapter,
  SerializedScenario,
} from "../index.js";

type DemoContract = {
  services: {
    payments: {
      authorize(input: { amount: number }): Promise<{ ok: true }>;
    };
  };
  functions: {
    generateId(prefix: string): string;
  };
  errors: {
    paymentDeclined(input: { reason: string }): Error;
  };
};

describe("public type exports", () => {
  it("re-exports contract error factory argument tuples", () => {
    assertType<ContractErrorFactoryArguments<DemoContract, "paymentDeclined">>([
      { reason: "blocked" },
    ]);
  });

  it("exports the scenario adapter contract", () => {
    assertType<ScenarioAdapter>({
      async deleteScenario(_scenarioId: string): Promise<void> {},
      loadScenario(_scenarioId: string) {
        return undefined;
      },
      async saveScenario(_scenario: SerializedScenario): Promise<void> {},
    });
  });

  it("exports the file adapter option shape", () => {
    assertType<FileScenarioAdapterOptions>({ directory: ".tmp/scenarios" });
    assertType<FileScenarioAdapterOptions>({});
  });
});
