import { readFile } from "node:fs/promises";

import { assertType, describe, expect, it } from "vitest";

import {
  JsonScenarioStorageAdapter,
  createRuntime,
  createScenario,
  type ContractErrorFactoryInput,
  type ContractErrorFactoryName,
  type ContractFunctionName,
  type ContractFunctionReturnValue,
  type ContractServiceMethodName,
  type ContractServiceMethodReturnValue,
  type ContractServiceName,
  type IScenarioStorageAdapter,
  type JsonScenarioStorageAdapterOptions,
  type RuntimeOptions,
  type ScenarioBuilder,
  type ScenarioOptions,
  type SerializedAction,
  type SerializedScenario,
  type SerializedTarget,
  type SutContract,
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

const demoAdapter: IScenarioStorageAdapter = {
  async deleteScenario(_scenarioId: string): Promise<void> {},
  loadScenario(_scenarioId: string) {
    return undefined;
  },
  async saveScenario(_scenario: SerializedScenario): Promise<void> {},
};

describe("core public types", () => {
  it("exports the serialized scenario model", () => {
    assertType<SerializedTarget>({ kind: "function", function: "generateId" });
    assertType<SerializedTarget>({
      kind: "service-method",
      method: "authorize",
      service: "payments",
    });
    assertType<SerializedAction>({ kind: "return", value: { ok: true } });
    assertType<SerializedAction>({ kind: "throw-message", message: "boom" });
    assertType<SerializedAction>({
      kind: "throw-factory",
      factory: "paymentDeclined",
      input: { reason: "blocked" },
    });
    assertType<SerializedScenario>({
      id: "scenario-1",
      version: 1,
      createdAt: new Date().toISOString(),
      rules: [
        {
          target: { kind: "function", function: "generateId" },
          callNumber: 1,
          action: { kind: "throw-message", message: "boom" },
        },
      ],
    });
  });

  it("exports contract utility types for the typed surface", () => {
    assertType<SutContract>({
      services: {
        payments: {
          authorize: async (_input: {
            amount: number;
          }): Promise<{ ok: true }> => ({ ok: true }),
        },
      },
      functions: {
        generateId: (prefix: string) => `${prefix}-1`,
      },
      errors: {
        paymentDeclined: (input: { reason: string }) => new Error(input.reason),
      },
    });
    assertType<ContractServiceName<DemoContract>>("payments");
    assertType<ContractServiceMethodName<DemoContract, "payments">>(
      "authorize",
    );
    assertType<ContractFunctionName<DemoContract>>("generateId");
    assertType<ContractErrorFactoryName<DemoContract>>("paymentDeclined");
    assertType<ContractFunctionReturnValue<DemoContract, "generateId">>("id-1");
    assertType<
      ContractServiceMethodReturnValue<DemoContract, "payments", "authorize">
    >({
      ok: true,
    });
    assertType<ContractErrorFactoryInput<DemoContract, "paymentDeclined">>({
      reason: "blocked",
    });

    // @ts-expect-error: unknown service method names must be rejected by the contract utilities.
    assertType<ContractServiceMethodName<DemoContract, "payments">>("refund");
  });

  it("exports stable placeholder api names", () => {
    expect(typeof JsonScenarioStorageAdapter).toBe("function");
    expect(typeof createScenario).toBe("function");
    expect(typeof createRuntime).toBe("function");
    assertType<typeof JsonScenarioStorageAdapter>(JsonScenarioStorageAdapter);
    assertType<(options?: ScenarioOptions) => ScenarioBuilder<DemoContract>>(
      createScenario<DemoContract>,
    );
    assertType<typeof createRuntime>(createRuntime);
    assertType<RuntimeOptions<DemoContract>>({
      directory: ".tmp/scenarios",
      errorFactories: {
        paymentDeclined: (input) => new Error(input.reason),
      },
    });
    assertType<ScenarioOptions>({});
    assertType<ScenarioOptions>({ adapter: demoAdapter });
    assertType<ScenarioOptions>({ directory: ".tmp/scenarios" });
    assertType<JsonScenarioStorageAdapterOptions>({
      directory: ".tmp/scenarios",
    });
    assertType<JsonScenarioStorageAdapterOptions>({});
    assertType<RuntimeOptions<DemoContract>>({});
    assertType<RuntimeOptions<DemoContract>>({ adapter: demoAdapter });
    assertType<RuntimeOptions<DemoContract>>({ directory: ".tmp/scenarios" });

    // @ts-expect-error adapter and directory cannot be used together.
    const _invalidScenarioOptions: ScenarioOptions = {
      directory: ".tmp/scenarios",
      adapter: demoAdapter,
    };
    // @ts-expect-error adapter and directory cannot be used together.
    const _invalidRuntimeOptions: RuntimeOptions<DemoContract> = {
      directory: ".tmp/scenarios",
      adapter: demoAdapter,
    };
  });

  it("creates a synchronous scenario builder with a stable id", () => {
    const scenario = createScenario<DemoContract>({
      directory: ".tmp/scenarios",
    });

    expect(typeof scenario.id).toBe("string");
    expect(scenario.id).not.toHaveLength(0);
    expect(typeof scenario.service).toBe("function");
    expect(typeof scenario.fn).toBe("function");
    expect(typeof scenario.save).toBe("function");
    expect(typeof scenario.dispose).toBe("function");
  });

  it("generates unique stable scenario ids across builder usage", () => {
    const firstScenario = createScenario<DemoContract>({
      directory: ".tmp/scenarios",
    });
    const secondScenario = createScenario<DemoContract>({
      directory: ".tmp/scenarios",
    });

    const chainedScenario = firstScenario
      .fn("generateId")
      .onCall(1)
      .returns("generated-1");

    expect(firstScenario.id).toMatch(
      /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i,
    );
    expect(secondScenario.id).toMatch(
      /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i,
    );
    expect(firstScenario.id).not.toBe(secondScenario.id);
    expect(chainedScenario).toBe(firstScenario);
    expect(chainedScenario.id).toBe(firstScenario.id);
  });

  it("preserves typed sync and async function wrapper names and signatures", () => {
    const runtime = createRuntime<DemoContract>({
      directory: ".tmp/scenarios",
    });

    assertType<(prefix: string) => string>(
      runtime.wrapSyncFunction("generateId", (prefix: string) => `${prefix}-1`),
    );

    assertType<(prefix: string) => Promise<string>>(
      runtime.wrapAsyncFunction("fetchId", async (prefix: string) =>
        Promise.resolve(`${prefix}-1`),
      ),
    );

    runtime.wrapSyncFunction(
      // @ts-expect-error: wrapSyncFunction must reject function names outside the contract.
      "missingFunction",
      (prefix: string) => `${prefix}-1`,
    );

    // @ts-expect-error: wrapAsyncFunction must reject synchronous contract functions.
    runtime.wrapAsyncFunction("generateId", (prefix: string) => `${prefix}-1`);
  });

  it("keeps function option types next to their runtime entrypoints", async () => {
    const [indexSource, typesSource] = await Promise.all([
      readFile(new URL("../index.ts", import.meta.url), "utf8"),
      readFile(new URL("../types.ts", import.meta.url), "utf8"),
    ]);

    expect(indexSource).toContain("export type ScenarioOptions =");
    expect(indexSource).toContain("export type RuntimeOptions<");
    expect(typesSource).not.toContain("export type ScenarioOptions =");
    expect(typesSource).not.toContain("export type RuntimeOptions<");
  });
});
