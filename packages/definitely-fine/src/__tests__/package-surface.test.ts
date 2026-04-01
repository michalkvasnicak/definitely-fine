import { execFile } from "node:child_process";
import { rm } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";

import { assertType, describe, expect, it } from "vitest";

import {
  createScenario,
  getRuntimeScenarioId,
  runWithRuntimeScenarioContext,
  type ContractErrorFactoryInput,
  type ContractFunctionName,
  type ContractServiceMethodName,
  type RuntimeOptions,
  type RuntimeScenarioContext,
  type ScenarioAdapter,
  type ScenarioBuilder,
  type ScenarioOptions,
  type SerializedScenario,
} from "../index.js";

type DemoContract = {
  services: {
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

const execFileAsync = promisify(execFile);

const demoAdapter: ScenarioAdapter = {
  async deleteScenario(_scenarioId: string): Promise<void> {},
  loadScenario(_scenarioId: string) {
    return undefined;
  },
  async saveScenario(_scenario: SerializedScenario): Promise<void> {},
};

async function buildPackageEntrypoint(): Promise<void> {
  await execFileAsync("pnpm", ["--filter", "definitely-fine", "build"], {
    cwd: fileURLToPath(new URL("../../../..", import.meta.url)),
  });
}

async function resetBuiltPackageEntrypoint(): Promise<void> {
  await rm(fileURLToPath(new URL("../../dist", import.meta.url)), {
    force: true,
    recursive: true,
  });
  await buildPackageEntrypoint();
}

async function importPackageEntrypoint(): Promise<
  typeof import("../index.js")
> {
  const packageName = "definitely-fine";

  return import(packageName);
}

describe("package surface", () => {
  it("smoke imports the package entrypoint", async () => {
    await resetBuiltPackageEntrypoint();

    const mod = await importPackageEntrypoint();

    expect(Object.keys(mod).sort()).toEqual([
      "RuntimeConfigurationError",
      "createRuntime",
      "createScenario",
      "getRuntimeScenarioId",
      "runWithRuntimeScenarioContext",
    ]);
    expect(typeof mod.RuntimeConfigurationError).toBe("function");
    expect(typeof mod.createScenario).toBe("function");
    expect(typeof mod.createRuntime).toBe("function");
    expect(typeof mod.getRuntimeScenarioId).toBe("function");
    expect(typeof mod.runWithRuntimeScenarioContext).toBe("function");

    const activeScenarioId = await mod.runWithRuntimeScenarioContext(
      { scenarioId: "built-package-scenario" },
      async () => {
        await Promise.resolve();

        return mod.getRuntimeScenarioId();
      },
    );

    expect(activeScenarioId).toBe("built-package-scenario");
    expect(mod.getRuntimeScenarioId()).toBeUndefined();

    const scenario = mod.createScenario<DemoContract>({
      directory: ".tmp/scenarios",
    });

    expect(typeof scenario.id).toBe("string");
    expect(scenario.id).not.toHaveLength(0);
    expect(typeof scenario.save).toBe("function");
    expect(typeof scenario.dispose).toBe("function");
  });

  it("typechecks the exported package surface", () => {
    assertType<(options: ScenarioOptions) => ScenarioBuilder<DemoContract>>(
      createScenario<DemoContract>,
    );
    assertType<RuntimeScenarioContext>({ scenarioId: "scenario-1" });
    assertType<RuntimeScenarioContext>({});
    assertType<string | undefined>(getRuntimeScenarioId());
    assertType<string>(
      runWithRuntimeScenarioContext({ scenarioId: "scenario-1" }, () => {
        return "inside-scope";
      }),
    );
    assertType<Promise<string>>(
      runWithRuntimeScenarioContext({ scenarioId: "scenario-1" }, async () => {
        return "inside-async-scope";
      }),
    );
    assertType<ContractFunctionName<DemoContract>>("generateId");
    assertType<ContractServiceMethodName<DemoContract, "payments">>(
      "authorize",
    );
    assertType<ContractErrorFactoryInput<DemoContract, "paymentDeclined">>({
      reason: "blocked",
    });
    assertType<SerializedScenario>({
      id: "scenario-1",
      version: 1,
      createdAt: new Date().toISOString(),
      rules: [],
    });
    assertType<RuntimeOptions<DemoContract>>({
      scenarioId: "scenario-1",
      directory: ".tmp/scenarios",
      cache: { policy: "cache-forever" },
      errorFactories: {
        paymentDeclined: (input) => new Error(input.reason),
      },
    });
    assertType<RuntimeOptions<DemoContract>>({
      directory: ".tmp/scenarios",
      cache: { policy: "cache-forever" },
    });
    assertType<ScenarioOptions>({
      directory: ".tmp/scenarios",
      adapter: demoAdapter,
    });
    assertType<ScenarioOptions>({
      adapter: demoAdapter,
    });
    assertType<RuntimeOptions<DemoContract>>({
      directory: ".tmp/scenarios",
      adapter: demoAdapter,
      cache: { policy: "cache-forever" },
    });
    assertType<RuntimeOptions<DemoContract>>({
      adapter: demoAdapter,
      cache: { policy: "cache-forever" },
    });

    // @ts-expect-error: the package entrypoint must reject unknown function names from the contract.
    assertType<ContractFunctionName<DemoContract>>("missingFunction");

    // @ts-expect-error: Step 1 still requires a directory for scenario persistence.
    assertType<ScenarioOptions>({});

    // @ts-expect-error: Step 1 still requires a directory for runtime loading.
    assertType<RuntimeOptions<DemoContract>>({
      cache: { policy: "cache-forever" },
    });
  });
});
