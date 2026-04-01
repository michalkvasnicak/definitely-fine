import { mkdtemp, rm } from "node:fs/promises";
import { join } from "node:path";
import { tmpdir } from "node:os";

import { describe, expect, it, vi } from "vitest";

import {
  createRuntime,
  createScenario,
  type SerializedScenario,
} from "../index.js";

type DemoContract = {
  services: Record<string, never>;
  functions: {
    generateId(prefix: string): string;
  };
  errors: Record<string, never>;
};

describe("adapter runtime behavior", () => {
  it("loads persisted scenarios through an explicit runtime adapter", () => {
    const adapter = {
      deleteScenario: vi.fn(async (_scenarioId: string): Promise<void> => {}),
      loadScenario: vi.fn(
        (scenarioId: string): SerializedScenario | undefined => {
          if (scenarioId !== "adapter-scenario") {
            return undefined;
          }

          return {
            id: scenarioId,
            version: 1,
            createdAt: new Date("2026-04-01T00:00:00.000Z").toISOString(),
            rules: [
              {
                target: { kind: "function", function: "generateId" },
                callNumber: 1,
                action: { kind: "return", value: "generated-from-adapter" },
              },
            ],
          };
        },
      ),
      saveScenario: vi.fn(
        async (_scenario: SerializedScenario): Promise<void> => {},
      ),
    };

    const runtime = createRuntime<DemoContract>({
      scenarioId: "adapter-scenario",
      adapter,
      cache: { policy: "cache-forever" },
    });
    const wrappedGenerateId = runtime.wrapSyncFunction(
      "generateId",
      (prefix: string) => `${prefix}-fallback`,
    );

    expect(wrappedGenerateId("cache")).toBe("generated-from-adapter");
    expect(adapter.loadScenario).toHaveBeenCalledOnce();
    expect(adapter.loadScenario).toHaveBeenCalledWith("adapter-scenario");
    expect(adapter.saveScenario).not.toHaveBeenCalled();
    expect(adapter.deleteScenario).not.toHaveBeenCalled();
  });

  it("reloads ttl-cached adapter misses into active interception on a later wrap", async () => {
    const reloadedScenario: SerializedScenario = {
      id: "adapter-reload",
      version: 1,
      createdAt: new Date("2026-04-01T00:00:00.000Z").toISOString(),
      rules: [
        {
          target: { kind: "function", function: "generateId" },
          callNumber: 1,
          action: { kind: "return", value: "reloaded-from-adapter" },
        },
      ],
    };
    const adapterResponses: Array<SerializedScenario | undefined> = [
      undefined,
      reloadedScenario,
    ];
    const adapter = {
      deleteScenario: vi.fn(async (_scenarioId: string): Promise<void> => {}),
      loadScenario: vi.fn(
        (scenarioId: string): SerializedScenario | undefined => {
          expect(scenarioId).toBe("adapter-reload");

          if (adapterResponses.length > 0) {
            return adapterResponses.shift();
          }

          return reloadedScenario;
        },
      ),
      saveScenario: vi.fn(
        async (_scenario: SerializedScenario): Promise<void> => {},
      ),
    };
    const generateId = (prefix: string) => `${prefix}-fallback`;

    vi.useFakeTimers();

    try {
      vi.setSystemTime(new Date("2026-04-01T01:00:00.000Z"));
      const runtime = createRuntime<DemoContract>({
        scenarioId: "adapter-reload",
        adapter,
        cache: { policy: "ttl", ttlMs: 1 },
      });

      expect(runtime.wrapSyncFunction("generateId", generateId)).toBe(
        generateId,
      );

      vi.advanceTimersByTime(2);

      const wrappedGenerateId = runtime.wrapSyncFunction(
        "generateId",
        generateId,
      );

      expect(wrappedGenerateId).not.toBe(generateId);
      expect(wrappedGenerateId("cache")).toBe("reloaded-from-adapter");
      expect(adapter.loadScenario).toHaveBeenCalledTimes(2);
      expect(adapter.saveScenario).not.toHaveBeenCalled();
      expect(adapter.deleteScenario).not.toHaveBeenCalled();
    } finally {
      vi.useRealTimers();
    }
  });

  it("keeps directory-backed runtime loading working through the default file adapter", async () => {
    const directory = await mkdtemp(
      join(tmpdir(), "definitely-fine-scenario-"),
    );

    try {
      const scenario = createScenario<DemoContract>({ directory });

      scenario.fn("generateId").onCall(1).returns("generated-1");
      await scenario.save();

      const runtime = createRuntime<DemoContract>({
        scenarioId: scenario.id,
        directory,
        cache: { policy: "cache-forever" },
      });
      const wrappedGenerateId = runtime.wrapSyncFunction(
        "generateId",
        (prefix: string) => `${prefix}-fallback`,
      );

      expect(wrappedGenerateId("cache")).toBe("generated-1");

      await scenario.dispose();
    } finally {
      await rm(directory, { force: true, recursive: true });
    }
  });
});
