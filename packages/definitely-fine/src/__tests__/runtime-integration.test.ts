import { mkdtemp, rm } from "node:fs/promises";
import { join } from "node:path";
import { tmpdir } from "node:os";

import { describe, expect, it } from "vitest";

import { createRuntime, createScenario } from "../index.js";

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
        scenarioId: scenario.id,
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

      expect(wrappedGenerateId("order")).toBe("order-1");
      expect(wrappedGenerateId("order")).toBe("generated-from-disk");
      expect(wrappedGenerateId("order")).toBe("order-2");
      expect(generateIdCalls).toBe(2);

      await expect(wrappedAuthorize({ amount: 10 })).resolves.toEqual({
        ok: true,
      });
      await expect(wrappedAuthorize({ amount: 10 })).rejects.toMatchObject({
        name: "PaymentDeclinedError",
        reason: "from-disk",
      });
      await expect(wrappedAuthorize({ amount: 10 })).resolves.toEqual({
        ok: true,
      });
      expect(authorizeCalls).toBe(2);

      expect(wrappedMath.double({ value: 2 })).toBe(4);
      expect(wrappedMath.double({ value: 2 })).toBe(99);
      expect(wrappedMath.double({ value: 2 })).toBe(4);
    } finally {
      await rm(directory, { force: true, recursive: true });
    }
  });
});
