import { access, mkdtemp, rm } from "node:fs/promises";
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

describe("scenario dispose adapter behavior", () => {
  it("disposes explicit adapter scenarios through deleteScenario and stays idempotent", async () => {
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

    await scenario.dispose();
    await scenario.dispose();

    expect(adapter.deleteScenario).toHaveBeenCalledTimes(2);
    expect(adapter.deleteScenario).toHaveBeenNthCalledWith(1, scenario.id);
    expect(adapter.deleteScenario).toHaveBeenNthCalledWith(2, scenario.id);
    expect(adapter.loadScenario).not.toHaveBeenCalled();
    expect(adapter.saveScenario).not.toHaveBeenCalled();
  });

  it("keeps default file-backed disposal idempotent", async () => {
    const directory = await mkdtemp(
      join(tmpdir(), "definitely-fine-scenario-"),
    );

    try {
      const scenario = createScenario<DemoContract>({ directory });

      scenario.fn("generateId").onCall(1).returns("generated-from-file");
      await scenario.save();

      await access(join(directory, `${scenario.id}.json`));

      await scenario.dispose();
      await scenario.dispose();

      await expect(
        access(join(directory, `${scenario.id}.json`)),
      ).rejects.toThrow();
    } finally {
      await rm(directory, { force: true, recursive: true });
    }
  });
});
