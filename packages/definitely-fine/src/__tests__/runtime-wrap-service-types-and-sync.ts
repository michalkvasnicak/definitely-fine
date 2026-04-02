import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { assertType, describe, expect, it } from "vitest";

import {
  createRuntime,
  createScenario,
  runWithRuntimeScenarioContext,
} from "../index.js";
import { type DemoContract } from "./runtime-wrap-service.fixtures.js";

describe("runtime service wrappers", () => {
  it("preserves typed service wrapper names, method signatures, and service shape", () => {
    const runtime = createRuntime<DemoContract>({
      directory: ".tmp/scenarios",
      cache: { policy: "cache-forever" },
    });

    assertType<(input: { amount: number }) => Promise<{ ok: true }>>(
      runtime.wrapAsyncServiceMethod(
        "payments",
        "authorize",
        async (_input: { amount: number }) => ({ ok: true }),
      ),
    );

    assertType<(input: { value: number }) => number>(
      runtime.wrapSyncServiceMethod(
        "math",
        "double",
        (input: { value: number }) => {
          return input.value * 2;
        },
      ),
    );

    assertType<{
      authorize(input: { amount: number }): Promise<{ ok: true }>;
      refund(input: { id: string }): Promise<{ refunded: true }>;
    }>(
      runtime.wrapAsyncService("payments", {
        authorize: async (_input: { amount: number }) => ({ ok: true }),
        refund: async (_input: { id: string }) => ({ refunded: true }),
      }),
    );

    assertType<{
      double(input: { value: number }): number;
      triple(input: { value: number }): number;
    }>(
      runtime.wrapSyncService("math", {
        double: (input: { value: number }) => input.value * 2,
        triple: (input: { value: number }) => input.value * 3,
      }),
    );

    runtime.wrapAsyncServiceMethod(
      "payments",
      // @ts-expect-error: wrapAsyncServiceMethod must reject method names outside the contract.
      "capture",
      async (_input: { amount: number }) => ({ ok: true }),
    );

    runtime.wrapAsyncService(
      // @ts-expect-error: wrapAsyncService must reject service names outside the contract.
      "orders",
      {
        authorize: async (_input: { amount: number }) => ({ ok: true }),
        refund: async (_input: { id: string }) => ({ refunded: true }),
      },
    );

    runtime.wrapAsyncServiceMethod(
      "math",
      // @ts-expect-error: wrapAsyncServiceMethod must reject sync service methods.
      "double",
      async (_input: { value: number }) => 2,
    );

    runtime.wrapSyncServiceMethod(
      "payments",
      // @ts-expect-error: wrapSyncServiceMethod must reject async methods.
      "authorize",
      (_input: { amount: number }) => ({ ok: true }),
    );
  });

  it("wraps a targeted service method without changing the unmatched first call", async () => {
    const directory = await mkdtemp(
      join(tmpdir(), "definitely-fine-scenario-"),
    );

    try {
      const scenario = createScenario<DemoContract>({ directory });

      scenario.service("payments").method("authorize").onCall(2).returns({
        ok: true,
      });
      await scenario.save();

      const runtime = createRuntime<DemoContract>({
        directory,
        cache: { policy: "cache-forever" },
      });
      let authorizeCalls = 0;

      async function authorize(_input: {
        amount: number;
      }): Promise<{ ok: true }> {
        authorizeCalls += 1;

        return { ok: true };
      }

      const wrappedAuthorize = runtime.wrapAsyncServiceMethod(
        "payments",
        "authorize",
        authorize,
      );

      expect(wrappedAuthorize).not.toBe(authorize);
      await expect(
        runWithRuntimeScenarioContext({ scenarioId: scenario.id }, () => {
          return wrappedAuthorize({ amount: 10 });
        }),
      ).resolves.toEqual({ ok: true });
      expect(authorizeCalls).toBe(1);
    } finally {
      await rm(directory, { force: true, recursive: true });
    }
  });

  it("restores the outer ambient scenario after an inner async scope rejects for a reused targeted sync service wrapper", async () => {
    const directory = await mkdtemp(
      join(tmpdir(), "definitely-fine-scenario-"),
    );

    try {
      const firstScenario = createScenario<DemoContract>({ directory });
      const secondScenario = createScenario<DemoContract>({ directory });

      firstScenario.service("math").method("double").onCall(1).returns(101);
      firstScenario.service("math").method("double").onCall(2).returns(303);
      secondScenario.service("math").method("double").onCall(1).returns(202);
      await firstScenario.save();
      await secondScenario.save();

      const runtime = createRuntime<DemoContract>({
        directory,
        cache: { policy: "cache-forever" },
      });
      let doubleCalls = 0;

      function double(input: { value: number }): number {
        doubleCalls += 1;

        return input.value * 2;
      }

      const wrappedDouble = runtime.wrapSyncServiceMethod(
        "math",
        "double",
        double,
      );

      await runWithRuntimeScenarioContext(
        { scenarioId: firstScenario.id },
        async () => {
          await Promise.resolve();

          expect(wrappedDouble({ value: 2 })).toBe(101);
          await expect(
            runWithRuntimeScenarioContext(
              { scenarioId: secondScenario.id },
              async () => {
                await new Promise((resolve) => setTimeout(resolve, 0));

                expect(wrappedDouble({ value: 2 })).toBe(202);
                throw new Error("inner-scope-failure");
              },
            ),
          ).rejects.toThrow("inner-scope-failure");
          expect(wrappedDouble({ value: 2 })).toBe(303);
        },
      );
      expect(wrappedDouble({ value: 2 })).toBe(4);
      expect(doubleCalls).toBe(1);
    } finally {
      await rm(directory, { force: true, recursive: true });
    }
  });

  it("keeps matched sync service-method interceptions synchronous", async () => {
    const directory = await mkdtemp(
      join(tmpdir(), "definitely-fine-scenario-"),
    );

    try {
      const scenario = createScenario<DemoContract>({ directory });

      scenario.service("math").method("double").onCall(2).returns(99);
      await scenario.save();

      const runtime = createRuntime<DemoContract>({
        directory,
        cache: { policy: "cache-forever" },
      });
      let doubleCalls = 0;

      function double(input: { value: number }): number {
        doubleCalls += 1;

        return input.value * 2;
      }

      const wrappedDouble = runtime.wrapSyncServiceMethod(
        "math",
        "double",
        double,
      );

      expect(
        runWithRuntimeScenarioContext({ scenarioId: scenario.id }, () => {
          return wrappedDouble({ value: 2 });
        }),
      ).toBe(4);
      expect(
        runWithRuntimeScenarioContext({ scenarioId: scenario.id }, () => {
          return wrappedDouble({ value: 2 });
        }),
      ).toBe(99);
      expect(
        runWithRuntimeScenarioContext({ scenarioId: scenario.id }, () => {
          return wrappedDouble({ value: 2 });
        }),
      ).toBe(4);
      expect(doubleCalls).toBe(2);
    } finally {
      await rm(directory, { force: true, recursive: true });
    }
  });

  it("wraps only the targeted methods on a service object", async () => {
    const directory = await mkdtemp(
      join(tmpdir(), "definitely-fine-scenario-"),
    );

    try {
      const scenario = createScenario<DemoContract>({ directory });

      scenario.service("payments").method("authorize").onCall(2).returns({
        ok: true,
      });
      await scenario.save();

      const runtime = createRuntime<DemoContract>({
        directory,
        cache: { policy: "cache-forever" },
      });
      let authorizeCalls = 0;

      const payments = {
        authorize: async (_input: {
          amount: number;
        }): Promise<{ ok: true }> => {
          authorizeCalls += 1;

          return { ok: true };
        },
        refund: async (_input: { id: string }): Promise<{ refunded: true }> => {
          return { refunded: true };
        },
      };

      const wrappedPayments = runtime.wrapAsyncService("payments", payments);

      expect(wrappedPayments).not.toBe(payments);
      expect(wrappedPayments.authorize).not.toBe(payments.authorize);
      expect(wrappedPayments.refund).not.toBe(payments.refund);
      await expect(wrappedPayments.refund({ id: "refund-1" })).resolves.toEqual(
        {
          refunded: true,
        },
      );
      await expect(
        runWithRuntimeScenarioContext({ scenarioId: scenario.id }, () => {
          return wrappedPayments.authorize({ amount: 10 });
        }),
      ).resolves.toEqual({ ok: true });
      expect(authorizeCalls).toBe(1);
    } finally {
      await rm(directory, { force: true, recursive: true });
    }
  });

  it("keeps matched sync whole-service interceptions synchronous", async () => {
    const directory = await mkdtemp(
      join(tmpdir(), "definitely-fine-scenario-"),
    );

    try {
      const scenario = createScenario<DemoContract>({ directory });

      scenario.service("math").method("double").onCall(2).returns(99);
      await scenario.save();

      const runtime = createRuntime<DemoContract>({
        directory,
        cache: { policy: "cache-forever" },
      });
      let doubleCalls = 0;

      const math = {
        double: (input: { value: number }): number => {
          doubleCalls += 1;

          return input.value * 2;
        },
        triple: (input: { value: number }): number => {
          return input.value * 3;
        },
      };

      const wrappedMath = runtime.wrapSyncService("math", math);

      expect(wrappedMath).not.toBe(math);
      expect(wrappedMath.double).not.toBe(math.double);
      expect(wrappedMath.triple).not.toBe(math.triple);
      expect(wrappedMath.triple({ value: 2 })).toBe(6);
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
      expect(doubleCalls).toBe(2);
    } finally {
      await rm(directory, { force: true, recursive: true });
    }
  });

  it("shares sync service-method counters across direct and whole-service wrappers", async () => {
    const directory = await mkdtemp(
      join(tmpdir(), "definitely-fine-scenario-"),
    );

    try {
      const scenario = createScenario<DemoContract>({ directory });

      scenario.service("math").method("double").onCall(2).returns(99);
      await scenario.save();

      const runtime = createRuntime<DemoContract>({
        directory,
        cache: { policy: "cache-forever" },
      });
      let directCalls = 0;
      let serviceCalls = 0;

      function directDouble(input: { value: number }): number {
        directCalls += 1;

        return input.value * 2;
      }

      const math = {
        double: (input: { value: number }): number => {
          serviceCalls += 1;

          return input.value * 2;
        },
        triple: (input: { value: number }): number => {
          return input.value * 3;
        },
      };

      const wrappedDouble = runtime.wrapSyncServiceMethod(
        "math",
        "double",
        directDouble,
      );
      const wrappedMath = runtime.wrapSyncService("math", math);

      expect(
        runWithRuntimeScenarioContext({ scenarioId: scenario.id }, () => {
          return wrappedDouble({ value: 2 });
        }),
      ).toBe(4);
      expect(
        runWithRuntimeScenarioContext({ scenarioId: scenario.id }, () => {
          return wrappedMath.double({ value: 2 });
        }),
      ).toBe(99);
      expect(
        runWithRuntimeScenarioContext({ scenarioId: scenario.id }, () => {
          return wrappedDouble({ value: 2 });
        }),
      ).toBe(4);
      expect(directCalls).toBe(2);
      expect(serviceCalls).toBe(0);
    } finally {
      await rm(directory, { force: true, recursive: true });
    }
  });
});
