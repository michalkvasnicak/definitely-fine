import { describe, expect, it, vi } from "vitest";

import { RuntimeScenario } from "../runtime-matcher.js";
import { RuntimeScenarioCacheService } from "../services/impls/RuntimeScenarioCacheService.js";
import type { SerializedScenario } from "../types.js";

function createSerializedScenario(scenarioId: string): SerializedScenario {
  return {
    id: scenarioId,
    version: 1,
    createdAt: new Date("2026-04-01T00:00:00.000Z").toISOString(),
    rules: [],
  };
}

describe("runtime scenario cache service", () => {
  it("stores and returns cached runtime scenarios by id", () => {
    const cacheService = new RuntimeScenarioCacheService();
    const runtimeScenario = new RuntimeScenario(
      "scenario-1",
      createSerializedScenario("scenario-1"),
    );

    expect(cacheService.has("scenario-1")).toBe(false);
    expect(cacheService.get("scenario-1")).toBeUndefined();

    cacheService.set("scenario-1", runtimeScenario);

    expect(cacheService.has("scenario-1")).toBe(true);
    expect(cacheService.get("scenario-1")).toBe(runtimeScenario);
  });

  it("evicts cached runtime scenarios after the configured inactivity ttl", () => {
    const cacheService = new RuntimeScenarioCacheService({ ttlMs: 10 });
    const runtimeScenario = new RuntimeScenario(
      "scenario-1",
      createSerializedScenario("scenario-1"),
    );

    vi.useFakeTimers();

    try {
      cacheService.set("scenario-1", runtimeScenario);

      vi.advanceTimersByTime(5);
      expect(cacheService.get("scenario-1")).toBe(runtimeScenario);

      vi.advanceTimersByTime(5);
      expect(cacheService.has("scenario-1")).toBe(true);

      vi.advanceTimersByTime(6);
      expect(cacheService.has("scenario-1")).toBe(false);
      expect(cacheService.get("scenario-1")).toBeUndefined();
    } finally {
      vi.useRealTimers();
    }
  });
});
