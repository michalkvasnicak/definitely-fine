import { mkdtemp, rm } from "node:fs/promises";
import { join } from "node:path";
import { tmpdir } from "node:os";

import { describe, expect, it } from "vitest";

import {
  createRuntime,
  createScenario,
  RuntimeConfigurationError,
  runWithRuntimeScenarioContext,
} from "../index.js";

type DemoContract = {
  services: {
    payments: {
      authorize(input: { amount: number }): Promise<{ ok: true }>;
    };
  };
  functions: {
    generateId(prefix: string): string;
    fetchId(prefix: string): Promise<string>;
  };
  errors: {
    paymentDeclined(input: { reason: string }): Error;
  };
};

class PaymentDeclinedError extends Error {
  readonly reason: string;

  constructor(reason: string) {
    super(`payment declined: ${reason}`);
    this.name = "PaymentDeclinedError";
    this.reason = reason;
  }
}

const demoErrorFactories = {
  paymentDeclined(input: { reason: string }): Error {
    return new PaymentDeclinedError(input.reason);
  },
};

function runWithScenario<T>(scenarioId: string, callback: () => T): T {
  return runWithRuntimeScenarioContext({ scenarioId }, callback);
}

describe("runtime function wrappers", () => {
  it("keeps unmatched function wrappers transparent when the active scenario has no matching rule", async () => {
    const directory = await mkdtemp(
      join(tmpdir(), "definitely-fine-scenario-"),
    );

    try {
      const scenario = createScenario<DemoContract>({ directory });

      scenario
        .service("payments")
        .method("authorize")
        .onCall(1)
        .returns({ ok: true });
      await scenario.save();

      const runtime = createRuntime<DemoContract>({
        directory,
        cache: { policy: "cache-forever" },
      });
      const generateId = (prefix: string) => `${prefix}-1`;
      const wrappedGenerateId = runtime.wrapSyncFunction(
        "generateId",
        generateId,
      );

      expect(wrappedGenerateId).not.toBe(generateId);
      expect(
        runWithScenario(scenario.id, () => {
          return wrappedGenerateId("order");
        }),
      ).toBe("order-1");
      expect(wrappedGenerateId("order")).toBe("order-1");
    } finally {
      await rm(directory, { force: true, recursive: true });
    }
  });

  it("returns configured values for matched standalone function calls and falls through otherwise", async () => {
    const directory = await mkdtemp(
      join(tmpdir(), "definitely-fine-scenario-"),
    );

    try {
      const scenario = createScenario<DemoContract>({ directory });

      scenario.fn("generateId").onCall(2).returns("generated-2");
      await scenario.save();

      const runtime = createRuntime<DemoContract>({
        directory,
        cache: { policy: "cache-forever" },
      });
      let invocationCount = 0;

      function generateId(prefix: string): string {
        invocationCount += 1;

        return `${prefix}-${invocationCount}`;
      }

      const wrappedGenerateId = runtime.wrapSyncFunction(
        "generateId",
        generateId,
      );

      expect(wrappedGenerateId).not.toBe(generateId);
      expect(
        runWithScenario(scenario.id, () => {
          return wrappedGenerateId("order");
        }),
      ).toBe("order-1");
      expect(
        runWithScenario(scenario.id, () => {
          return wrappedGenerateId("order");
        }),
      ).toBe("generated-2");
      expect(
        runWithScenario(scenario.id, () => {
          return wrappedGenerateId("order");
        }),
      ).toBe("order-2");
      expect(invocationCount).toBe(2);
    } finally {
      await rm(directory, { force: true, recursive: true });
    }
  });

  it("throws configured messages for matched standalone function calls", async () => {
    const directory = await mkdtemp(
      join(tmpdir(), "definitely-fine-scenario-"),
    );

    try {
      const scenario = createScenario<DemoContract>({ directory });

      scenario.fn("generateId").onCall(2).throwsMessage("blocked");
      await scenario.save();

      const runtime = createRuntime<DemoContract>({
        directory,
        cache: { policy: "cache-forever" },
      });
      let invocationCount = 0;

      function generateId(prefix: string): string {
        invocationCount += 1;

        return `${prefix}-${invocationCount}`;
      }

      const wrappedGenerateId = runtime.wrapSyncFunction(
        "generateId",
        generateId,
      );

      expect(
        runWithScenario(scenario.id, () => wrappedGenerateId("order")),
      ).toBe("order-1");
      expect(() =>
        runWithScenario(scenario.id, () => wrappedGenerateId("order")),
      ).toThrowError("blocked");
      expect(
        runWithScenario(scenario.id, () => wrappedGenerateId("order")),
      ).toBe("order-2");
      expect(invocationCount).toBe(2);
    } finally {
      await rm(directory, { force: true, recursive: true });
    }
  });

  it("throws configured factory errors for matched standalone sync function calls", async () => {
    const directory = await mkdtemp(
      join(tmpdir(), "definitely-fine-scenario-"),
    );

    try {
      const scenario = createScenario<DemoContract>({ directory });

      scenario
        .fn("generateId")
        .onCall(2)
        .throwsFactory("paymentDeclined", { reason: "sync-blocked" });
      await scenario.save();

      const runtime = createRuntime<DemoContract>({
        directory,
        cache: { policy: "cache-forever" },
        errorFactories: demoErrorFactories,
      });
      let invocationCount = 0;

      function generateId(prefix: string): string {
        invocationCount += 1;

        return `${prefix}-${invocationCount}`;
      }

      const wrappedGenerateId = runtime.wrapSyncFunction(
        "generateId",
        generateId,
      );

      expect(
        runWithScenario(scenario.id, () => wrappedGenerateId("order")),
      ).toBe("order-1");

      try {
        runWithScenario(scenario.id, () => wrappedGenerateId("order"));
        throw new Error("expected wrappedGenerateId to throw");
      } catch (error) {
        expect(error).toBeInstanceOf(PaymentDeclinedError);
        expect(error).toMatchObject({ reason: "sync-blocked" });
      }

      expect(
        runWithScenario(scenario.id, () => wrappedGenerateId("order")),
      ).toBe("order-2");
      expect(invocationCount).toBe(2);
    } finally {
      await rm(directory, { force: true, recursive: true });
    }
  });

  it("throws a runtime configuration error when a matched sync function factory is unregistered", async () => {
    const directory = await mkdtemp(
      join(tmpdir(), "definitely-fine-scenario-"),
    );

    try {
      const scenario = createScenario<DemoContract>({ directory });

      scenario
        .fn("generateId")
        .onCall(2)
        .throwsFactory("paymentDeclined", { reason: "sync-missing" });
      await scenario.save();

      const runtime = createRuntime<DemoContract>({
        directory,
        cache: { policy: "cache-forever" },
      });
      let invocationCount = 0;

      function generateId(prefix: string): string {
        invocationCount += 1;

        return `${prefix}-${invocationCount}`;
      }

      const wrappedGenerateId = runtime.wrapSyncFunction(
        "generateId",
        generateId,
      );

      expect(
        runWithScenario(scenario.id, () => wrappedGenerateId("order")),
      ).toBe("order-1");

      try {
        runWithScenario(scenario.id, () => wrappedGenerateId("order"));
        throw new Error("expected wrappedGenerateId to throw");
      } catch (error) {
        expect(error).toBeInstanceOf(RuntimeConfigurationError);
        expect(error).toMatchObject({
          message: 'No runtime error factory registered for "paymentDeclined".',
        });
      }

      expect(
        runWithScenario(scenario.id, () => wrappedGenerateId("order")),
      ).toBe("order-2");
      expect(invocationCount).toBe(2);
    } finally {
      await rm(directory, { force: true, recursive: true });
    }
  });

  it("returns configured values for matched async standalone function calls and falls through otherwise", async () => {
    const directory = await mkdtemp(
      join(tmpdir(), "definitely-fine-scenario-"),
    );

    try {
      const scenario = createScenario<DemoContract>({ directory });

      scenario.fn("fetchId").onCall(2).returns("generated-async-2");
      await scenario.save();

      const runtime = createRuntime<DemoContract>({
        directory,
        cache: { policy: "cache-forever" },
      });
      let invocationCount = 0;

      async function fetchId(prefix: string): Promise<string> {
        invocationCount += 1;

        return `${prefix}-${invocationCount}`;
      }

      const wrappedFetchId = runtime.wrapAsyncFunction("fetchId", fetchId);

      expect(wrappedFetchId).not.toBe(fetchId);

      const firstCall = runWithScenario(scenario.id, () =>
        wrappedFetchId("order"),
      );

      expect(firstCall).toBeInstanceOf(Promise);
      await expect(firstCall).resolves.toBe("order-1");

      const secondCall = runWithScenario(scenario.id, () =>
        wrappedFetchId("order"),
      );

      expect(secondCall).toBeInstanceOf(Promise);
      await expect(secondCall).resolves.toBe("generated-async-2");

      const thirdCall = runWithScenario(scenario.id, () =>
        wrappedFetchId("order"),
      );

      expect(thirdCall).toBeInstanceOf(Promise);
      await expect(thirdCall).resolves.toBe("order-2");
      expect(invocationCount).toBe(2);
    } finally {
      await rm(directory, { force: true, recursive: true });
    }
  });

  it("rejects matched async standalone function calls with the configured message", async () => {
    const directory = await mkdtemp(
      join(tmpdir(), "definitely-fine-scenario-"),
    );

    try {
      const scenario = createScenario<DemoContract>({ directory });

      scenario.fn("fetchId").onCall(2).throwsMessage("blocked async");
      await scenario.save();

      const runtime = createRuntime<DemoContract>({
        directory,
        cache: { policy: "cache-forever" },
      });
      let invocationCount = 0;

      async function fetchId(prefix: string): Promise<string> {
        invocationCount += 1;

        return `${prefix}-${invocationCount}`;
      }

      const wrappedFetchId = runtime.wrapAsyncFunction("fetchId", fetchId);

      await expect(
        runWithScenario(scenario.id, () => wrappedFetchId("order")),
      ).resolves.toBe("order-1");

      const secondCall = runWithScenario(scenario.id, () =>
        wrappedFetchId("order"),
      );

      expect(secondCall).toBeInstanceOf(Promise);
      await expect(secondCall).rejects.toThrowError("blocked async");
      await expect(
        runWithScenario(scenario.id, () => wrappedFetchId("order")),
      ).resolves.toBe("order-2");
      expect(invocationCount).toBe(2);
    } finally {
      await rm(directory, { force: true, recursive: true });
    }
  });

  it("rejects matched promise-returning standalone function calls without throwing synchronously", async () => {
    const directory = await mkdtemp(
      join(tmpdir(), "definitely-fine-scenario-"),
    );

    try {
      const scenario = createScenario<DemoContract>({ directory });

      scenario.fn("fetchId").onCall(2).throwsMessage("blocked promise");
      await scenario.save();

      const runtime = createRuntime<DemoContract>({
        directory,
        cache: { policy: "cache-forever" },
      });
      let invocationCount = 0;

      function fetchId(prefix: string): Promise<string> {
        invocationCount += 1;

        return Promise.resolve(`${prefix}-${invocationCount}`);
      }

      const wrappedFetchId = runtime.wrapAsyncFunction("fetchId", fetchId);

      await expect(
        runWithScenario(scenario.id, () => wrappedFetchId("order")),
      ).resolves.toBe("order-1");

      const secondCall = runWithScenario(scenario.id, () =>
        wrappedFetchId("order"),
      );

      expect(secondCall).toBeInstanceOf(Promise);
      await expect(secondCall).rejects.toThrowError("blocked promise");
      await expect(
        runWithScenario(scenario.id, () => wrappedFetchId("order")),
      ).resolves.toBe("order-2");
      expect(invocationCount).toBe(2);
    } finally {
      await rm(directory, { force: true, recursive: true });
    }
  });

  it("keeps matched first-call sync interceptions synchronous when function source mentions Promise APIs", async () => {
    const directory = await mkdtemp(
      join(tmpdir(), "definitely-fine-scenario-"),
    );

    try {
      const scenario = createScenario<DemoContract>({ directory });

      scenario.fn("generateId").onCall(1).returns("generated-sync-1");
      await scenario.save();

      const runtime = createRuntime<DemoContract>({
        directory,
        cache: { policy: "cache-forever" },
      });

      function generateId(prefix: string): string {
        return `${prefix}-Promise.resolve-marker`;
      }

      const wrappedGenerateId = runtime.wrapSyncFunction(
        "generateId",
        generateId,
      );
      const firstCall = runWithScenario(scenario.id, () =>
        wrappedGenerateId("order"),
      );

      expect(firstCall).not.toBeInstanceOf(Promise);
      expect(firstCall).toBe("generated-sync-1");
      expect(wrappedGenerateId("order")).toBe("order-Promise.resolve-marker");
    } finally {
      await rm(directory, { force: true, recursive: true });
    }
  });

  it("follows repeated alternating ambient scenario ids on one reused wrapped function and clears no-context state afterward", async () => {
    const directory = await mkdtemp(
      join(tmpdir(), "definitely-fine-scenario-"),
    );

    try {
      const firstScenario = createScenario<DemoContract>({ directory });
      const secondScenario = createScenario<DemoContract>({ directory });

      firstScenario.fn("generateId").onCall(1).returns("generated-a-1");
      firstScenario.fn("generateId").onCall(2).returns("generated-a-2");
      secondScenario.fn("generateId").onCall(1).returns("generated-b-1");
      secondScenario.fn("generateId").onCall(2).returns("generated-b-2");
      await firstScenario.save();
      await secondScenario.save();

      const runtime = createRuntime<DemoContract>({
        directory,
        cache: { policy: "cache-forever" },
      });
      let invocationCount = 0;

      function generateId(prefix: string): string {
        invocationCount += 1;

        return `${prefix}-${invocationCount}`;
      }

      const wrappedGenerateId = runtime.wrapSyncFunction(
        "generateId",
        generateId,
      );

      expect(
        await runWithRuntimeScenarioContext(
          { scenarioId: firstScenario.id },
          async () => {
            await Promise.resolve();

            return wrappedGenerateId("order");
          },
        ),
      ).toBe("generated-a-1");
      expect(
        await runWithRuntimeScenarioContext(
          { scenarioId: secondScenario.id },
          async () => {
            await Promise.resolve();

            return wrappedGenerateId("order");
          },
        ),
      ).toBe("generated-b-1");
      expect(
        await runWithRuntimeScenarioContext(
          { scenarioId: firstScenario.id },
          async () => {
            await new Promise((resolve) => setTimeout(resolve, 0));

            return wrappedGenerateId("order");
          },
        ),
      ).toBe("generated-a-2");
      expect(
        await runWithRuntimeScenarioContext(
          { scenarioId: secondScenario.id },
          async () => {
            await new Promise((resolve) => setTimeout(resolve, 0));

            return wrappedGenerateId("order");
          },
        ),
      ).toBe("generated-b-2");
      expect(wrappedGenerateId("order")).toBe("order-1");
      expect(invocationCount).toBe(1);
    } finally {
      await rm(directory, { force: true, recursive: true });
    }
  });

  it("keeps unmatched standalone functions behaviorally transparent", async () => {
    const directory = await mkdtemp(
      join(tmpdir(), "definitely-fine-scenario-"),
    );

    try {
      const scenario = createScenario<DemoContract>({ directory });

      scenario
        .service("payments")
        .method("authorize")
        .onCall(1)
        .throwsMessage("blocked");
      await scenario.save();

      const runtime = createRuntime<DemoContract>({
        directory,
        cache: { policy: "cache-forever" },
      });

      function generateId(prefix: string): string {
        return `${prefix}-unmatched`;
      }

      const wrappedGenerateId = runtime.wrapSyncFunction(
        "generateId",
        generateId,
      );

      expect(wrappedGenerateId).not.toBe(generateId);
      expect(
        runWithScenario(scenario.id, () => {
          return wrappedGenerateId("order");
        }),
      ).toBe("order-unmatched");
    } finally {
      await rm(directory, { force: true, recursive: true });
    }
  });
});
