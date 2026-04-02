import { describe, expect, it } from "vitest";

import { resolveScenarioStorageSelection } from "../adapter-resolution.js";
import type { IScenarioStorageAdapter, SerializedScenario } from "../index.js";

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
  it("prefers an explicit adapter over directory metadata", () => {
    const adapter = createDemoAdapter();

    expect(
      resolveScenarioStorageSelection({
        adapter,
        directory: ".tmp/scenarios",
      }),
    ).toEqual({
      kind: "adapter",
      adapter,
      directory: ".tmp/scenarios",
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

  it("reports missing storage configuration when neither selector is present", () => {
    expect(resolveScenarioStorageSelection({})).toEqual({
      kind: "missing",
    });
  });
});
