import { mkdtemp, readdir, rm } from "node:fs/promises";
import { join } from "node:path";
import { tmpdir } from "node:os";

import { describe, expect, it, vi } from "vitest";

import {
  createScenario,
  type IScenarioStorageAdapter,
  type SerializedScenario,
} from "../index.js";

type DemoContract = {
  services: Record<string, never>;
  functions: {
    generateId(prefix: string): string;
  };
  errors: Record<string, never>;
};

describe("scenario save adapter behavior", () => {
  it("saves explicit adapter scenarios through saveScenario with the serialized payload", async () => {
    const adapter: IScenarioStorageAdapter = {
      deleteScenario: vi.fn(async (_scenarioId: string): Promise<void> => {}),
      loadScenario: vi.fn(
        (_scenarioId: string): SerializedScenario | undefined => undefined,
      ),
      saveScenario: vi.fn(
        async (_scenario: SerializedScenario): Promise<void> => {},
      ),
    };
    const scenario = createScenario<DemoContract>({ adapter });

    scenario.fn("generateId").onCall(1).returns("generated-from-adapter");

    await scenario.save();

    expect(adapter.saveScenario).toHaveBeenCalledOnce();
    expect(adapter.saveScenario).toHaveBeenCalledWith({
      id: scenario.id,
      version: 1,
      createdAt: expect.any(String),
      rules: [
        {
          target: { kind: "function", function: "generateId" },
          callNumber: 1,
          action: { kind: "return", value: "generated-from-adapter" },
        },
      ],
    });
    expect(adapter.loadScenario).not.toHaveBeenCalled();
    expect(adapter.deleteScenario).not.toHaveBeenCalled();
  });

  it("prefers the explicit adapter for save and dispose even when a directory is also provided", async () => {
    const directory = await mkdtemp(
      join(tmpdir(), "definitely-fine-scenario-"),
    );
    const adapter: IScenarioStorageAdapter = {
      deleteScenario: vi.fn(async (_scenarioId: string): Promise<void> => {}),
      loadScenario: vi.fn(
        (_scenarioId: string): SerializedScenario | undefined => undefined,
      ),
      saveScenario: vi.fn(
        async (_scenario: SerializedScenario): Promise<void> => {},
      ),
    };

    try {
      const scenario = createScenario<DemoContract>({ adapter, directory });

      scenario.fn("generateId").onCall(1).returns("generated-from-adapter");

      await scenario.save();
      await scenario.dispose();

      expect(adapter.saveScenario).toHaveBeenCalledOnce();
      expect(adapter.deleteScenario).toHaveBeenCalledOnce();
      expect(adapter.deleteScenario).toHaveBeenCalledWith(scenario.id);
      expect(await readdir(directory)).toEqual([]);
      expect(adapter.loadScenario).not.toHaveBeenCalled();
    } finally {
      await rm(directory, { force: true, recursive: true });
    }
  });
});
