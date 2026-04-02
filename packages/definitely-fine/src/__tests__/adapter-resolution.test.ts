import { describe, expect, it } from "vitest";

import { resolveScenarioStorageSelection } from "../adapter-resolution.js";
import type { IScenarioStorageAdapter, SerializedScenario } from "../index.js";
import { RuntimeConfigurationError } from "../runtime-errors.js";

function createDemoAdapter(): IScenarioStorageAdapter {
  return {
    async deleteScenario(_scenarioId: string): Promise<void> {},
    loadScenario(_scenarioId: string) {
      return undefined;
    },
    async saveScenario(_scenario: SerializedScenario): Promise<void> {},
  };
}

describe("adapter resolution", () => {
  it("rejects mixed adapter and directory configuration", () => {
    const adapter = createDemoAdapter();

    expect(() => {
      resolveScenarioStorageSelection({
        adapter,
        directory: ".tmp/scenarios",
      });
    }).toThrowError(
      new RuntimeConfigurationError(
        "A storage adapter and directory cannot be used together.",
      ),
    );
  });

  it("prefers an explicit adapter when one is provided", () => {
    const adapter = createDemoAdapter();

    expect(resolveScenarioStorageSelection({ adapter })).toEqual({
      kind: "adapter",
      adapter,
    });
  });

  it("falls back to the current directory-backed branch", () => {
    expect(
      resolveScenarioStorageSelection({ directory: ".tmp/scenarios" }),
    ).toEqual({
      kind: "directory",
      directory: ".tmp/scenarios",
    });
  });

  it("uses the built-in default adapter when neither selector is present", () => {
    expect(resolveScenarioStorageSelection({})).toEqual({
      kind: "default",
    });
  });
});
