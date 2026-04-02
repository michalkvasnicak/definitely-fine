import { execFile } from "node:child_process";
import { realpathSync } from "node:fs";
import {
  cp,
  mkdir,
  mkdtemp,
  readFile,
  readdir,
  rm,
  symlink,
} from "node:fs/promises";
import { dirname, join } from "node:path";
import { tmpdir } from "node:os";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";

import { assertType, describe, expect, it } from "vitest";

import {
  JsonScenarioStorageAdapter,
  createScenario,
  getRuntimeScenarioId,
  runWithRuntimeScenarioContext,
  type ContractErrorFactoryInput,
  type ContractFunctionName,
  type ContractServiceMethodName,
  type IScenarioStorageAdapter,
  type JsonScenarioStorageAdapterOptions,
  type RuntimeOptions,
  type RuntimeScenarioContext,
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
const packageRootDirectory = fileURLToPath(new URL("../..", import.meta.url));

const demoAdapter: IScenarioStorageAdapter = {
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
      "JsonScenarioStorageAdapter",
      "RuntimeConfigurationError",
      "createRuntime",
      "createScenario",
      "getRuntimeScenarioId",
      "resolveJsonScenarioStorageAdapterDirectory",
      "runWithRuntimeScenarioContext",
    ]);
    expect(typeof mod.JsonScenarioStorageAdapter).toBe("function");
    expect(typeof mod.RuntimeConfigurationError).toBe("function");
    expect(typeof mod.createScenario).toBe("function");
    expect(typeof mod.createRuntime).toBe("function");
    expect(typeof mod.getRuntimeScenarioId).toBe("function");
    expect(typeof mod.runWithRuntimeScenarioContext).toBe("function");

    const adapter = new mod.JsonScenarioStorageAdapter({
      directory: ".tmp/scenarios",
    });

    expect(typeof adapter.loadScenario).toBe("function");
    expect(typeof adapter.saveScenario).toBe("function");
    expect(typeof adapter.deleteScenario).toBe("function");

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

  it("runs custom adapter save, load, and delete end to end through the built package", async () => {
    await resetBuiltPackageEntrypoint();

    const mod = await importPackageEntrypoint();
    const directory = await mkdtemp(
      join(tmpdir(), "definitely-fine-package-surface-custom-adapter-"),
    );
    let persistedScenario: SerializedScenario | undefined;
    const saveCalls: string[] = [];
    const loadCalls: string[] = [];
    const deleteCalls: string[] = [];
    const adapter: IScenarioStorageAdapter = {
      async deleteScenario(scenarioId: string): Promise<void> {
        deleteCalls.push(scenarioId);

        if (persistedScenario?.id === scenarioId) {
          persistedScenario = undefined;
        }
      },
      loadScenario(scenarioId: string) {
        loadCalls.push(scenarioId);

        if (persistedScenario?.id !== scenarioId) {
          return undefined;
        }

        return persistedScenario;
      },
      async saveScenario(scenario: SerializedScenario): Promise<void> {
        saveCalls.push(scenario.id);
        persistedScenario = scenario;
      },
    };

    try {
      const scenario = mod.createScenario<DemoContract>({ adapter, directory });

      scenario.fn("generateId").onCall(1).returns("generated-from-adapter");
      await scenario.save();

      expect(saveCalls).toEqual([scenario.id]);
      expect(await readdir(directory)).toEqual([]);

      const runtime = mod.createRuntime<DemoContract>({
        scenarioId: scenario.id,
        adapter,
        directory,
        cache: { policy: "cache-forever" },
      });
      let generateIdCalls = 0;

      const wrappedGenerateId = runtime.wrapSyncFunction(
        "generateId",
        (prefix: string) => {
          generateIdCalls += 1;

          return `${prefix}-${generateIdCalls}`;
        },
      );

      expect(wrappedGenerateId("order")).toBe("generated-from-adapter");
      expect(wrappedGenerateId("order")).toBe("order-1");
      expect(loadCalls).toEqual([scenario.id]);
      expect(generateIdCalls).toBe(1);

      await scenario.dispose();

      expect(deleteCalls).toEqual([scenario.id]);
      expect(await readdir(directory)).toEqual([]);

      const runtimeAfterDispose = mod.createRuntime<DemoContract>({
        scenarioId: scenario.id,
        adapter,
        directory,
        cache: { policy: "cache-forever" },
      });

      const wrappedGenerateIdAfterDispose =
        runtimeAfterDispose.wrapSyncFunction("generateId", (prefix: string) => {
          generateIdCalls += 1;

          return `${prefix}-${generateIdCalls}`;
        });

      expect(wrappedGenerateIdAfterDispose("order")).toBe("order-2");
      expect(loadCalls).toEqual([scenario.id, scenario.id]);
      expect(generateIdCalls).toBe(2);
    } finally {
      await rm(directory, { force: true, recursive: true });
    }
  });

  it("typechecks the exported package surface", () => {
    assertType<typeof JsonScenarioStorageAdapter>(JsonScenarioStorageAdapter);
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
    assertType<JsonScenarioStorageAdapterOptions>({
      directory: ".tmp/scenarios",
    });
    assertType<JsonScenarioStorageAdapterOptions>({});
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

  it("supports default file adapter inference through a symlinked built package install", async () => {
    await resetBuiltPackageEntrypoint();

    const rootDirectory = await mkdtemp(
      join(tmpdir(), "definitely-fine-package-surface-symlink-"),
    );
    const installedPackageRoot = join(
      rootDirectory,
      "node_modules",
      "definitely-fine",
    );
    const scenario: SerializedScenario = {
      id: "symlinked-built-package-scenario",
      version: 1,
      createdAt: new Date("2026-04-01T00:00:00.000Z").toISOString(),
      rules: [],
    };
    const scenarioFilePath = join(
      realpathSync(rootDirectory),
      "node_modules",
      ".cache",
      "definitely-fine",
      "scenarios",
      `${scenario.id}.json`,
    );

    try {
      await mkdir(dirname(installedPackageRoot), { recursive: true });
      await symlink(packageRootDirectory, installedPackageRoot);

      await execFileAsync(
        "node",
        [
          "--input-type=module",
          "-e",
          `const mod = await import(process.env.DF_ENTRYPOINT_SPECIFIER); const adapter = new mod.JsonScenarioStorageAdapter({}); const scenario = { id: process.env.DF_SCENARIO_ID, version: 1, createdAt: "2026-04-01T00:00:00.000Z", rules: [] }; if (adapter.describeScenarioLocation?.(scenario.id) !== process.env.DF_EXPECTED_SCENARIO_FILE) { throw new Error(\`Unexpected scenario location: \${adapter.describeScenarioLocation?.(scenario.id)}\`); } await adapter.saveScenario(scenario);`,
        ],
        {
          cwd: rootDirectory,
          env: {
            ...process.env,
            DF_ENTRYPOINT_SPECIFIER: join(
              installedPackageRoot,
              "dist",
              "index.js",
            ),
            DF_EXPECTED_SCENARIO_FILE: scenarioFilePath,
            DF_SCENARIO_ID: scenario.id,
          },
        },
      );
      await expect(readFile(scenarioFilePath, "utf8")).resolves.toBe(
        JSON.stringify(scenario, null, 2),
      );
    } finally {
      await rm(rootDirectory, { force: true, recursive: true });
    }
  });

  it("fails fast for direct built entrypoint imports without node_modules ancestry", async () => {
    await resetBuiltPackageEntrypoint();

    const directEntrypointPath = join(packageRootDirectory, "dist", "index.js");

    await expect(
      execFileAsync(
        "node",
        [
          "--input-type=module",
          "-e",
          "const mod = await import(process.env.DF_ENTRYPOINT_SPECIFIER); new mod.JsonScenarioStorageAdapter({});",
        ],
        {
          cwd: fileURLToPath(new URL("../../../..", import.meta.url)),
          env: {
            ...process.env,
            DF_ENTRYPOINT_SPECIFIER: directEntrypointPath,
          },
        },
      ),
    ).rejects.toMatchObject({
      stderr: expect.stringContaining(
        `Could not infer the default file scenario adapter directory from ${realpathSync(directEntrypointPath)}. Provide an explicit directory instead.`,
      ),
    });
  });

  it("fails fast for copied built entrypoint imports outside an installed package path", async () => {
    await resetBuiltPackageEntrypoint();

    const rootDirectory = await mkdtemp(
      join(tmpdir(), "definitely-fine-package-surface-copied-dist-"),
    );
    const copiedPackageRoot = join(rootDirectory, "copied-definitely-fine");
    const copiedEntrypointPath = join(copiedPackageRoot, "dist", "index.js");

    try {
      await cp(
        join(packageRootDirectory, "dist"),
        join(copiedPackageRoot, "dist"),
        {
          recursive: true,
        },
      );

      await expect(
        execFileAsync(
          "node",
          [
            "--input-type=module",
            "-e",
            "const mod = await import(process.env.DF_ENTRYPOINT_SPECIFIER); new mod.JsonScenarioStorageAdapter({});",
          ],
          {
            cwd: fileURLToPath(new URL("../../../..", import.meta.url)),
            env: {
              ...process.env,
              DF_ENTRYPOINT_SPECIFIER: copiedEntrypointPath,
            },
          },
        ),
      ).rejects.toMatchObject({
        stderr: expect.stringContaining(
          `Could not infer the default file scenario adapter directory from ${realpathSync(copiedEntrypointPath)}. Provide an explicit directory instead.`,
        ),
      });
    } finally {
      await rm(rootDirectory, { force: true, recursive: true });
    }
  });
});
