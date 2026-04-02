import { access, mkdtemp, readdir, rm } from "node:fs/promises";
import { join } from "node:path";
import { tmpdir } from "node:os";

import { describe, expect, it, vi } from "vitest";

import {
  createRuntime,
  createScenario,
  runWithRuntimeScenarioContext,
  type SerializedScenario,
} from "../index.js";

type DemoContract = {
  services: {
    math: {
      double(input: { value: number }): number;
    };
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

class PaymentDeclinedError extends Error {
  readonly reason: string;

  constructor(reason: string) {
    super(`payment declined: ${reason}`);
    this.name = "PaymentDeclinedError";
    this.reason = reason;
  }
}

class MathService {
  #multiplier = 2;

  double(input: { value: number }): number {
    return input.value * this.#multiplier;
  }
}

describe("runtime integration", () => {
  it("saves, loads, and disposes a default file-backed scenario end to end", async () => {
    const directory = await mkdtemp(
      join(tmpdir(), "definitely-fine-scenario-"),
    );

    try {
      const scenario = createScenario<DemoContract>({ directory });

      scenario.fn("generateId").onCall(1).returns("generated-from-file");

      await scenario.save();
      await access(join(directory, `${scenario.id}.json`));

      const runtime = createRuntime<DemoContract>({
        directory,
        cache: { policy: "cache-forever" },
      });
      let generateIdCalls = 0;

      function generateId(prefix: string): string {
        generateIdCalls += 1;

        return `${prefix}-${generateIdCalls}`;
      }

      const wrappedGenerateId = runtime.wrapSyncFunction(
        "generateId",
        generateId,
      );

      expect(
        runWithRuntimeScenarioContext({ scenarioId: scenario.id }, () => {
          return wrappedGenerateId("order");
        }),
      ).toBe("generated-from-file");
      expect(wrappedGenerateId("order")).toBe("order-1");
      expect(generateIdCalls).toBe(1);

      await scenario.dispose();
      await expect(
        access(join(directory, `${scenario.id}.json`)),
      ).rejects.toThrow();

      const runtimeAfterDispose = createRuntime<DemoContract>({
        directory,
        cache: { policy: "cache-forever" },
      });

      const wrappedGenerateIdAfterDispose =
        runtimeAfterDispose.wrapSyncFunction("generateId", generateId);

      expect(wrappedGenerateIdAfterDispose("order")).toBe("order-2");
      expect(generateIdCalls).toBe(2);
    } finally {
      await rm(directory, { force: true, recursive: true });
    }
  });

  it("saves, loads, and disposes an explicit custom adapter end to end", async () => {
    const directory = await mkdtemp(
      join(tmpdir(), "definitely-fine-scenario-"),
    );
    let persistedScenario: SerializedScenario | undefined;
    const adapter = {
      deleteScenario: vi.fn(async (scenarioId: string): Promise<void> => {
        if (persistedScenario?.id === scenarioId) {
          persistedScenario = undefined;
        }
      }),
      loadScenario: vi.fn((scenarioId: string) => {
        if (persistedScenario?.id !== scenarioId) {
          return undefined;
        }

        return persistedScenario;
      }),
      saveScenario: vi.fn(async (scenario): Promise<void> => {
        persistedScenario = scenario;
      }),
    };

    try {
      const scenario = createScenario<DemoContract>({ adapter, directory });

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
      expect(await readdir(directory)).toEqual([]);

      const runtime = createRuntime<DemoContract>({
        adapter,
        directory,
        cache: { policy: "cache-forever" },
      });
      let generateIdCalls = 0;

      function generateId(prefix: string): string {
        generateIdCalls += 1;

        return `${prefix}-${generateIdCalls}`;
      }

      const wrappedGenerateId = runtime.wrapSyncFunction(
        "generateId",
        generateId,
      );

      expect(
        runWithRuntimeScenarioContext({ scenarioId: scenario.id }, () => {
          return wrappedGenerateId("order");
        }),
      ).toBe("generated-from-adapter");
      expect(wrappedGenerateId("order")).toBe("order-1");
      expect(generateIdCalls).toBe(1);
      expect(adapter.loadScenario).toHaveBeenCalledOnce();

      await scenario.dispose();

      expect(adapter.deleteScenario).toHaveBeenCalledOnce();
      expect(adapter.deleteScenario).toHaveBeenCalledWith(scenario.id);
      expect(await readdir(directory)).toEqual([]);

      const runtimeAfterDispose = createRuntime<DemoContract>({
        adapter,
        directory,
        cache: { policy: "cache-forever" },
      });

      const wrappedGenerateIdAfterDispose =
        runtimeAfterDispose.wrapSyncFunction("generateId", generateId);

      expect(
        runWithRuntimeScenarioContext({ scenarioId: scenario.id }, () => {
          return wrappedGenerateIdAfterDispose("order");
        }),
      ).toBe("order-2");
      expect(generateIdCalls).toBe(2);
      expect(adapter.loadScenario).toHaveBeenCalledTimes(2);
    } finally {
      await rm(directory, { force: true, recursive: true });
    }
  });

  it("keeps repeated alternating ambient scenario ids stable across reused runtime wrappers without cache bleed", async () => {
    const directory = await mkdtemp(
      join(tmpdir(), "definitely-fine-scenario-"),
    );

    try {
      const firstScenario = createScenario<DemoContract>({ directory });
      const secondScenario = createScenario<DemoContract>({ directory });

      firstScenario.fn("generateId").onCall(1).returns("generated-a-1");
      firstScenario.fn("generateId").onCall(2).returns("generated-a-2");
      firstScenario
        .service("payments")
        .method("authorize")
        .onCall(1)
        .throwsMessage("declined-a-1");
      firstScenario
        .service("payments")
        .method("authorize")
        .onCall(2)
        .throwsMessage("declined-a-2");
      firstScenario.service("math").method("double").onCall(1).returns(11);
      firstScenario.service("math").method("double").onCall(2).returns(33);
      secondScenario.fn("generateId").onCall(1).returns("generated-b-1");
      secondScenario.fn("generateId").onCall(2).returns("generated-b-2");
      secondScenario
        .service("payments")
        .method("authorize")
        .onCall(1)
        .throwsMessage("declined-b-1");
      secondScenario
        .service("payments")
        .method("authorize")
        .onCall(2)
        .throwsMessage("declined-b-2");
      secondScenario.service("math").method("double").onCall(1).returns(22);
      secondScenario.service("math").method("double").onCall(2).returns(44);
      await firstScenario.save();
      await secondScenario.save();

      const runtime = createRuntime<DemoContract>({
        directory,
        cache: { policy: "cache-forever" },
      });
      let generateIdCalls = 0;
      let authorizeCalls = 0;

      function generateId(prefix: string): string {
        generateIdCalls += 1;

        return `${prefix}-${generateIdCalls}`;
      }

      async function authorize(_input: {
        amount: number;
      }): Promise<{ ok: true }> {
        authorizeCalls += 1;

        return { ok: true };
      }

      const wrappedGenerateId = runtime.wrapSyncFunction(
        "generateId",
        generateId,
      );
      const wrappedAuthorize = runtime.wrapAsyncServiceMethod(
        "payments",
        "authorize",
        authorize,
      );
      const wrappedMath = runtime.wrapSyncService("math", new MathService());

      await runWithRuntimeScenarioContext(
        { scenarioId: firstScenario.id },
        async () => {
          await Promise.resolve();

          expect(wrappedGenerateId("order")).toBe("generated-a-1");
          await expect(wrappedAuthorize({ amount: 10 })).rejects.toThrow(
            "declined-a-1",
          );
          expect(wrappedMath.double({ value: 2 })).toBe(11);
        },
      );
      await runWithRuntimeScenarioContext(
        { scenarioId: secondScenario.id },
        async () => {
          await Promise.resolve();

          expect(wrappedGenerateId("order")).toBe("generated-b-1");
          await expect(wrappedAuthorize({ amount: 10 })).rejects.toThrow(
            "declined-b-1",
          );
          expect(wrappedMath.double({ value: 2 })).toBe(22);
        },
      );
      await runWithRuntimeScenarioContext(
        { scenarioId: firstScenario.id },
        async () => {
          await new Promise((resolve) => setTimeout(resolve, 0));

          expect(wrappedGenerateId("order")).toBe("generated-a-2");
          await expect(wrappedAuthorize({ amount: 10 })).rejects.toThrow(
            "declined-a-2",
          );
          expect(wrappedMath.double({ value: 2 })).toBe(33);
        },
      );
      await runWithRuntimeScenarioContext(
        { scenarioId: secondScenario.id },
        async () => {
          await new Promise((resolve) => setTimeout(resolve, 0));

          expect(wrappedGenerateId("order")).toBe("generated-b-2");
          await expect(wrappedAuthorize({ amount: 10 })).rejects.toThrow(
            "declined-b-2",
          );
          expect(wrappedMath.double({ value: 2 })).toBe(44);
        },
      );
      expect(wrappedGenerateId("order")).toBe("order-1");
      await expect(wrappedAuthorize({ amount: 10 })).resolves.toEqual({
        ok: true,
      });
      expect(wrappedMath.double({ value: 2 })).toBe(4);
      expect(generateIdCalls).toBe(1);
      expect(authorizeCalls).toBe(1);
    } finally {
      await rm(directory, { force: true, recursive: true });
    }
  });

  it("uses the active ambient scenario when contexts conflict", async () => {
    const directory = await mkdtemp(
      join(tmpdir(), "definitely-fine-scenario-"),
    );

    try {
      const explicitScenario = createScenario<DemoContract>({ directory });
      const ambientScenario = createScenario<DemoContract>({ directory });

      explicitScenario.fn("generateId").onCall(1).returns("explicit-generate");
      explicitScenario.service("math").method("double").onCall(1).returns(77);
      ambientScenario.fn("generateId").onCall(1).returns("ambient-generate");
      ambientScenario.service("math").method("double").onCall(1).returns(88);
      await explicitScenario.save();
      await ambientScenario.save();

      const runtime = createRuntime<DemoContract>({
        directory,
        cache: { policy: "cache-forever" },
      });
      let generateIdCalls = 0;

      function generateId(prefix: string): string {
        generateIdCalls += 1;

        return `${prefix}-${generateIdCalls}`;
      }

      const wrappedGenerateId = runtime.wrapSyncFunction(
        "generateId",
        generateId,
      );
      const wrappedMath = runtime.wrapSyncService("math", new MathService());

      await runWithRuntimeScenarioContext(
        { scenarioId: ambientScenario.id },
        async () => {
          await Promise.resolve();

          expect(wrappedGenerateId("order")).toBe("ambient-generate");
          expect(wrappedMath.double({ value: 2 })).toBe(88);
        },
      );
      expect(generateIdCalls).toBe(0);
    } finally {
      await rm(directory, { force: true, recursive: true });
    }
  });

  it("executes saved scenarios end to end across function, method, and whole-service wrappers", async () => {
    const directory = await mkdtemp(
      join(tmpdir(), "definitely-fine-scenario-"),
    );

    try {
      const scenario = createScenario<DemoContract>({ directory });

      scenario.fn("generateId").onCall(2).returns("generated-from-disk");
      scenario
        .service("payments")
        .method("authorize")
        .onCall(2)
        .throwsFactory("paymentDeclined", { reason: "from-disk" });
      scenario.service("math").method("double").onCall(2).returns(99);
      await scenario.save();

      const runtime = createRuntime<DemoContract>({
        directory,
        cache: { policy: "cache-forever" },
        errorFactories: {
          paymentDeclined(input: { reason: string }): Error {
            return new PaymentDeclinedError(input.reason);
          },
        },
      });
      let generateIdCalls = 0;
      let authorizeCalls = 0;

      function generateId(prefix: string): string {
        generateIdCalls += 1;

        return `${prefix}-${generateIdCalls}`;
      }

      async function authorize(_input: {
        amount: number;
      }): Promise<{ ok: true }> {
        authorizeCalls += 1;

        return { ok: true };
      }

      const wrappedGenerateId = runtime.wrapSyncFunction(
        "generateId",
        generateId,
      );
      const wrappedAuthorize = runtime.wrapAsyncServiceMethod(
        "payments",
        "authorize",
        authorize,
      );
      const wrappedMath = runtime.wrapSyncService("math", new MathService());

      expect(
        runWithRuntimeScenarioContext({ scenarioId: scenario.id }, () => {
          return wrappedGenerateId("order");
        }),
      ).toBe("order-1");
      expect(
        runWithRuntimeScenarioContext({ scenarioId: scenario.id }, () => {
          return wrappedGenerateId("order");
        }),
      ).toBe("generated-from-disk");
      expect(
        runWithRuntimeScenarioContext({ scenarioId: scenario.id }, () => {
          return wrappedGenerateId("order");
        }),
      ).toBe("order-2");
      expect(generateIdCalls).toBe(2);

      await expect(
        runWithRuntimeScenarioContext({ scenarioId: scenario.id }, () => {
          return wrappedAuthorize({ amount: 10 });
        }),
      ).resolves.toEqual({ ok: true });
      await expect(
        runWithRuntimeScenarioContext({ scenarioId: scenario.id }, () => {
          return wrappedAuthorize({ amount: 10 });
        }),
      ).rejects.toMatchObject({
        name: "PaymentDeclinedError",
        reason: "from-disk",
      });
      await expect(
        runWithRuntimeScenarioContext({ scenarioId: scenario.id }, () => {
          return wrappedAuthorize({ amount: 10 });
        }),
      ).resolves.toEqual({ ok: true });
      expect(authorizeCalls).toBe(2);

      expect(
        runWithRuntimeScenarioContext({ scenarioId: scenario.id }, () => {
          return wrappedMath.double({ value: 2 });
        }),
      ).toBe(4);
      expect(
        runWithRuntimeScenarioContext({ scenarioId: scenario.id }, () => {
          return wrappedMath.double({ value: 2 });
        }),
      ).toBe(99);
      expect(
        runWithRuntimeScenarioContext({ scenarioId: scenario.id }, () => {
          return wrappedMath.double({ value: 2 });
        }),
      ).toBe(4);
    } finally {
      await rm(directory, { force: true, recursive: true });
    }
  });
});
