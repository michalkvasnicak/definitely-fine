import { describe, expect, it } from "vitest";

import {
  getRuntimeScenarioId,
  runWithRuntimeScenarioContext,
} from "../index.js";

describe("runtime scenario context", () => {
  it("exposes the active scenario id inside the scoped callback", () => {
    expect(getRuntimeScenarioId()).toBeUndefined();

    const result = runWithRuntimeScenarioContext(
      { scenarioId: "scenario-a" },
      () => {
        expect(getRuntimeScenarioId()).toBe("scenario-a");

        return "done";
      },
    );

    expect(result).toBe("done");
  });

  it("restores the previous scenario id after the scope ends", () => {
    runWithRuntimeScenarioContext({ scenarioId: "outer" }, () => {
      expect(getRuntimeScenarioId()).toBe("outer");

      runWithRuntimeScenarioContext({ scenarioId: "inner" }, () => {
        expect(getRuntimeScenarioId()).toBe("inner");
      });

      expect(getRuntimeScenarioId()).toBe("outer");
    });

    expect(getRuntimeScenarioId()).toBeUndefined();
  });

  it("preserves the active scenario id across await and timer boundaries", async () => {
    expect(getRuntimeScenarioId()).toBeUndefined();

    const result = await runWithRuntimeScenarioContext(
      { scenarioId: "scenario-a" },
      async () => {
        expect(getRuntimeScenarioId()).toBe("scenario-a");

        await Promise.resolve();

        expect(getRuntimeScenarioId()).toBe("scenario-a");

        await new Promise<void>((resolve) => {
          setTimeout(() => {
            expect(getRuntimeScenarioId()).toBe("scenario-a");
            resolve();
          }, 0);
        });

        expect(getRuntimeScenarioId()).toBe("scenario-a");

        return "async-done";
      },
    );

    expect(result).toBe("async-done");
    expect(getRuntimeScenarioId()).toBeUndefined();
  });

  it("restores the outer context after an async scoped callback throws", async () => {
    await expect(
      runWithRuntimeScenarioContext({ scenarioId: "outer" }, async () => {
        expect(getRuntimeScenarioId()).toBe("outer");

        await expect(
          runWithRuntimeScenarioContext({ scenarioId: "inner" }, async () => {
            expect(getRuntimeScenarioId()).toBe("inner");

            await Promise.resolve();

            throw new Error("inner-failure");
          }),
        ).rejects.toThrow("inner-failure");

        expect(getRuntimeScenarioId()).toBe("outer");
      }),
    ).resolves.toBeUndefined();

    expect(getRuntimeScenarioId()).toBeUndefined();
  });
});
