import { describe, expect, it, vi } from "vitest";

import { createRuntimeScenarioLoader } from "../runtime-loader.js";
import type { SerializedScenario } from "../types.js";

describe("runtime loader", () => {
  it("reuses runtime scenario state for the same scenario id across ttl reloads", () => {
    const loadedScenario: SerializedScenario = {
      id: "scenario-1",
      version: 1,
      createdAt: new Date("2026-04-01T00:00:00.000Z").toISOString(),
      rules: [
        {
          target: { kind: "function", function: "generateId" },
          callNumber: 1,
          action: { kind: "return", value: "generated-1" },
        },
      ],
    };
    const adapterResponses: Array<SerializedScenario | undefined> = [
      undefined,
      loadedScenario,
    ];
    const adapter = {
      deleteScenario: vi.fn(async (_scenarioId: string): Promise<void> => {}),
      loadScenario: vi.fn(
        (_scenarioId: string): SerializedScenario | undefined => {
          return adapterResponses.shift();
        },
      ),
      saveScenario: vi.fn(
        async (_scenario: SerializedScenario): Promise<void> => {},
      ),
    };

    vi.useFakeTimers();

    try {
      vi.setSystemTime(new Date("2026-04-01T01:00:00.000Z"));

      const loadRuntimeScenario = createRuntimeScenarioLoader({
        adapter,
        cache: { policy: "ttl", ttlMs: 1 },
        errorFactories: {},
      });
      const runtimeScenario = loadRuntimeScenario("scenario-1");

      expect(runtimeScenario?.id).toBe("scenario-1");
      expect(
        runtimeScenario?.resolveRuleMatch({
          kind: "function",
          function: "generateId",
        }),
      ).toBeUndefined();

      vi.advanceTimersByTime(2);

      const reloadedRuntimeScenario = loadRuntimeScenario("scenario-1");

      expect(reloadedRuntimeScenario).toBe(runtimeScenario);
      expect(
        reloadedRuntimeScenario?.resolveRuleMatch({
          kind: "function",
          function: "generateId",
        }),
      ).toEqual({
        callNumber: 1,
        rule: loadedScenario.rules[0],
      });
      expect(adapter.loadScenario).toHaveBeenCalledTimes(2);
    } finally {
      vi.useRealTimers();
    }
  });
});
