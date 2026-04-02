import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { describe, expect, it } from "vitest";

import {
  createRuntime,
  createScenario,
  RuntimeConfigurationError,
  runWithRuntimeScenarioContext,
} from "../index.js";
import {
  demoErrorFactories,
  type DemoContract,
  PaymentDeclinedError,
} from "./runtime-wrap-service.fixtures.js";

describe("runtime service wrappers async behavior", () => {
  it("keeps matched promise-returning service-method interceptions promise-based after fallthrough", async () => {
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

      function authorize(_input: { amount: number }): Promise<{ ok: true }> {
        authorizeCalls += 1;

        return Promise.resolve({ ok: true });
      }

      const wrappedAuthorize = runtime.wrapAsyncServiceMethod(
        "payments",
        "authorize",
        authorize,
      );

      await expect(
        runWithRuntimeScenarioContext({ scenarioId: scenario.id }, () => {
          return wrappedAuthorize({ amount: 10 });
        }),
      ).resolves.toEqual({ ok: true });

      const secondCall = runWithRuntimeScenarioContext(
        { scenarioId: scenario.id },
        () => {
          return wrappedAuthorize({ amount: 10 });
        },
      );

      expect(secondCall).toBeInstanceOf(Promise);
      await expect(secondCall).resolves.toEqual({ ok: true });
      await expect(
        runWithRuntimeScenarioContext({ scenarioId: scenario.id }, () => {
          return wrappedAuthorize({ amount: 10 });
        }),
      ).resolves.toEqual({ ok: true });
      expect(authorizeCalls).toBe(2);
    } finally {
      await rm(directory, { force: true, recursive: true });
    }
  });

  it("keeps matched promise-returning whole-service interceptions promise-based after fallthrough", async () => {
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
        authorize: (_input: { amount: number }): Promise<{ ok: true }> => {
          authorizeCalls += 1;

          return Promise.resolve({ ok: true });
        },
        refund: async (_input: { id: string }): Promise<{ refunded: true }> => {
          return { refunded: true };
        },
      };

      const wrappedPayments = runtime.wrapAsyncService("payments", payments);

      await expect(
        runWithRuntimeScenarioContext({ scenarioId: scenario.id }, () => {
          return wrappedPayments.authorize({ amount: 10 });
        }),
      ).resolves.toEqual({ ok: true });

      const secondCall = runWithRuntimeScenarioContext(
        { scenarioId: scenario.id },
        () => {
          return wrappedPayments.authorize({ amount: 10 });
        },
      );

      expect(secondCall).toBeInstanceOf(Promise);
      await expect(secondCall).resolves.toEqual({ ok: true });
      await expect(
        runWithRuntimeScenarioContext({ scenarioId: scenario.id }, () => {
          return wrappedPayments.authorize({ amount: 10 });
        }),
      ).resolves.toEqual({ ok: true });
      expect(authorizeCalls).toBe(2);
    } finally {
      await rm(directory, { force: true, recursive: true });
    }
  });

  it("keeps first-call promise-returning service-method interceptions promise-based", async () => {
    const directory = await mkdtemp(
      join(tmpdir(), "definitely-fine-scenario-"),
    );

    try {
      const scenario = createScenario<DemoContract>({ directory });

      scenario.service("payments").method("authorize").onCall(1).returns({
        ok: true,
      });
      await scenario.save();

      const runtime = createRuntime<DemoContract>({
        directory,
        cache: { policy: "cache-forever" },
      });
      let authorizeCalls = 0;

      function authorize(_input: { amount: number }): Promise<{ ok: true }> {
        authorizeCalls += 1;

        return Promise.resolve({ ok: true });
      }

      const wrappedAuthorize = runtime.wrapAsyncServiceMethod(
        "payments",
        "authorize",
        authorize,
      );

      const firstCall = runWithRuntimeScenarioContext(
        { scenarioId: scenario.id },
        () => {
          return wrappedAuthorize({ amount: 10 });
        },
      );

      expect(firstCall).toBeInstanceOf(Promise);
      await expect(firstCall).resolves.toEqual({ ok: true });
      expect(authorizeCalls).toBe(0);
    } finally {
      await rm(directory, { force: true, recursive: true });
    }
  });

  it("keeps first-call promise-returning whole-service interceptions promise-based", async () => {
    const directory = await mkdtemp(
      join(tmpdir(), "definitely-fine-scenario-"),
    );

    try {
      const scenario = createScenario<DemoContract>({ directory });

      scenario.service("payments").method("authorize").onCall(1).returns({
        ok: true,
      });
      await scenario.save();

      const runtime = createRuntime<DemoContract>({
        directory,
        cache: { policy: "cache-forever" },
      });
      let authorizeCalls = 0;

      const payments = {
        authorize: (_input: { amount: number }): Promise<{ ok: true }> => {
          authorizeCalls += 1;

          return Promise.resolve({ ok: true });
        },
        refund: async (_input: { id: string }): Promise<{ refunded: true }> => {
          return { refunded: true };
        },
      };

      const wrappedPayments = runtime.wrapAsyncService("payments", payments);

      const firstCall = runWithRuntimeScenarioContext(
        { scenarioId: scenario.id },
        () => {
          return wrappedPayments.authorize({ amount: 10 });
        },
      );

      expect(firstCall).toBeInstanceOf(Promise);
      await expect(firstCall).resolves.toEqual({ ok: true });
      expect(authorizeCalls).toBe(0);
    } finally {
      await rm(directory, { force: true, recursive: true });
    }
  });

  it("resolves ambient scenario ids per reused async whole-service invocation", async () => {
    const directory = await mkdtemp(
      join(tmpdir(), "definitely-fine-scenario-"),
    );

    try {
      const firstScenario = createScenario<DemoContract>({ directory });
      const secondScenario = createScenario<DemoContract>({ directory });

      firstScenario
        .service("payments")
        .method("authorize")
        .onCall(1)
        .throwsMessage("blocked-a");
      secondScenario
        .service("payments")
        .method("authorize")
        .onCall(1)
        .throwsMessage("blocked-b");
      await firstScenario.save();
      await secondScenario.save();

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

      await expect(
        runWithRuntimeScenarioContext(
          { scenarioId: firstScenario.id },
          async () => {
            await Promise.resolve();

            return wrappedPayments.authorize({ amount: 10 });
          },
        ),
      ).rejects.toThrow("blocked-a");
      await expect(
        runWithRuntimeScenarioContext(
          { scenarioId: secondScenario.id },
          async () => {
            await Promise.resolve();

            return wrappedPayments.authorize({ amount: 10 });
          },
        ),
      ).rejects.toThrow("blocked-b");
      await expect(wrappedPayments.authorize({ amount: 10 })).resolves.toEqual({
        ok: true,
      });
      expect(authorizeCalls).toBe(1);
    } finally {
      await rm(directory, { force: true, recursive: true });
    }
  });

  it("shares async service-method counters across direct and whole-service throw-message interceptions", async () => {
    const directory = await mkdtemp(
      join(tmpdir(), "definitely-fine-scenario-"),
    );

    try {
      const scenario = createScenario<DemoContract>({ directory });

      scenario
        .service("payments")
        .method("authorize")
        .onCall(2)
        .throwsMessage("blocked");
      await scenario.save();

      const runtime = createRuntime<DemoContract>({
        directory,
        cache: { policy: "cache-forever" },
      });
      let directCalls = 0;
      let serviceCalls = 0;

      async function directAuthorize(_input: {
        amount: number;
      }): Promise<{ ok: true }> {
        directCalls += 1;

        return { ok: true };
      }

      const payments = {
        authorize: async (_input: {
          amount: number;
        }): Promise<{ ok: true }> => {
          serviceCalls += 1;

          return { ok: true };
        },
        refund: async (_input: { id: string }): Promise<{ refunded: true }> => {
          return { refunded: true };
        },
      };

      const wrappedAuthorize = runtime.wrapAsyncServiceMethod(
        "payments",
        "authorize",
        directAuthorize,
      );
      const wrappedPayments = runtime.wrapAsyncService("payments", payments);

      await expect(
        runWithRuntimeScenarioContext({ scenarioId: scenario.id }, () => {
          return wrappedAuthorize({ amount: 10 });
        }),
      ).resolves.toEqual({ ok: true });
      await expect(
        runWithRuntimeScenarioContext({ scenarioId: scenario.id }, () => {
          return wrappedPayments.authorize({ amount: 10 });
        }),
      ).rejects.toThrow("blocked");
      await expect(
        runWithRuntimeScenarioContext({ scenarioId: scenario.id }, () => {
          return wrappedAuthorize({ amount: 10 });
        }),
      ).resolves.toEqual({ ok: true });
      expect(directCalls).toBe(2);
      expect(serviceCalls).toBe(0);
    } finally {
      await rm(directory, { force: true, recursive: true });
    }
  });

  it("rejects matched async whole-service calls with configured factory errors", async () => {
    const directory = await mkdtemp(
      join(tmpdir(), "definitely-fine-scenario-"),
    );

    try {
      const scenario = createScenario<DemoContract>({ directory });

      scenario
        .service("payments")
        .method("authorize")
        .onCall(2)
        .throwsFactory("paymentDeclined", { reason: "async-blocked" });
      await scenario.save();

      const runtime = createRuntime<DemoContract>({
        directory,
        cache: { policy: "cache-forever" },
        errorFactories: demoErrorFactories,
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

      await expect(
        runWithRuntimeScenarioContext({ scenarioId: scenario.id }, () => {
          return wrappedPayments.authorize({ amount: 10 });
        }),
      ).resolves.toEqual({ ok: true });

      const secondCall = runWithRuntimeScenarioContext(
        { scenarioId: scenario.id },
        () => {
          return wrappedPayments.authorize({ amount: 10 });
        },
      );

      expect(secondCall).toBeInstanceOf(Promise);

      try {
        await secondCall;
        throw new Error("expected second authorize call to reject");
      } catch (error) {
        expect(error).toBeInstanceOf(PaymentDeclinedError);
        expect(error).toMatchObject({ reason: "async-blocked" });
      }

      await expect(
        runWithRuntimeScenarioContext({ scenarioId: scenario.id }, () => {
          return wrappedPayments.authorize({ amount: 10 });
        }),
      ).resolves.toEqual({ ok: true });
      expect(authorizeCalls).toBe(2);
    } finally {
      await rm(directory, { force: true, recursive: true });
    }
  });

  it("rejects matched async whole-service calls with a runtime configuration error when the factory is unregistered", async () => {
    const directory = await mkdtemp(
      join(tmpdir(), "definitely-fine-scenario-"),
    );

    try {
      const scenario = createScenario<DemoContract>({ directory });

      scenario
        .service("payments")
        .method("authorize")
        .onCall(2)
        .throwsFactory("paymentDeclined", { reason: "async-missing" });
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

      await expect(
        runWithRuntimeScenarioContext({ scenarioId: scenario.id }, () => {
          return wrappedPayments.authorize({ amount: 10 });
        }),
      ).resolves.toEqual({ ok: true });

      const secondCall = runWithRuntimeScenarioContext(
        { scenarioId: scenario.id },
        () => {
          return wrappedPayments.authorize({ amount: 10 });
        },
      );

      expect(secondCall).toBeInstanceOf(Promise);

      try {
        await secondCall;
        throw new Error("expected second authorize call to reject");
      } catch (error) {
        expect(error).toBeInstanceOf(RuntimeConfigurationError);
        expect(error).toMatchObject({
          message: 'No runtime error factory registered for "paymentDeclined".',
        });
      }

      await expect(
        runWithRuntimeScenarioContext({ scenarioId: scenario.id }, () => {
          return wrappedPayments.authorize({ amount: 10 });
        }),
      ).resolves.toEqual({ ok: true });
      expect(authorizeCalls).toBe(2);
    } finally {
      await rm(directory, { force: true, recursive: true });
    }
  });
});
