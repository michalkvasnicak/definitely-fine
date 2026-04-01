import { realpathSync } from "node:fs";
import {
  mkdir,
  mkdtemp,
  readFile,
  rm,
  symlink,
  writeFile,
} from "node:fs/promises";
import { dirname, join } from "node:path";
import { tmpdir } from "node:os";
import { pathToFileURL } from "node:url";

import { describe, expect, it } from "vitest";

import {
  createFileScenarioAdapter,
  resolveFileScenarioAdapterDirectory,
} from "../file-scenario-adapter.js";
import type { SerializedScenario } from "../index.js";

function createSerializedScenario(scenarioId: string): SerializedScenario {
  return {
    id: scenarioId,
    version: 1,
    createdAt: new Date("2026-04-01T00:00:00.000Z").toISOString(),
    rules: [
      {
        target: { kind: "function", function: "generateId" },
        callNumber: 1,
        action: { kind: "return", value: "generated-1" },
      },
    ],
  };
}

describe("file scenario adapter", () => {
  it("saves, loads, describes, and deletes scenarios in an explicit directory", async () => {
    const directory = await mkdtemp(
      join(tmpdir(), "definitely-fine-file-adapter-"),
    );
    const scenario = createSerializedScenario("scenario-1");
    const adapter = createFileScenarioAdapter({ directory });
    const scenarioFilePath = join(directory, `${scenario.id}.json`);

    try {
      await adapter.saveScenario(scenario);

      await expect(readFile(scenarioFilePath, "utf8")).resolves.toBe(
        JSON.stringify(scenario, null, 2),
      );
      expect(adapter.describeScenarioLocation?.(scenario.id)).toBe(
        scenarioFilePath,
      );
      expect(adapter.loadScenario(scenario.id)).toEqual(scenario);

      await adapter.deleteScenario(scenario.id);

      expect(adapter.loadScenario(scenario.id)).toBeUndefined();
    } finally {
      await rm(directory, { force: true, recursive: true });
    }
  });

  it("rejects invalid persisted scenario data during load", async () => {
    const directory = await mkdtemp(
      join(tmpdir(), "definitely-fine-file-adapter-"),
    );
    const adapter = createFileScenarioAdapter({ directory });
    const scenarioId = "scenario-invalid";
    const scenarioFilePath = join(directory, `${scenarioId}.json`);

    try {
      await writeFile(
        scenarioFilePath,
        JSON.stringify({
          id: "different-id",
          version: 1,
          createdAt: "not-an-iso-timestamp",
          rules: [],
        }),
      );

      expect(() => adapter.loadScenario(scenarioId)).toThrowError(
        `Invalid persisted scenario data in ${scenarioFilePath}.`,
      );
    } finally {
      await rm(directory, { force: true, recursive: true });
    }
  });

  it("infers the default storage directory from an installed package path", async () => {
    const rootDirectory = await mkdtemp(
      join(tmpdir(), "definitely-fine-file-adapter-inference-"),
    );
    const moduleFilePath = join(
      rootDirectory,
      "node_modules",
      ".pnpm",
      "definitely-fine@1.0.0",
      "node_modules",
      "definitely-fine",
      "dist",
      "file-scenario-adapter.js",
    );

    try {
      await mkdir(dirname(moduleFilePath), { recursive: true });
      await writeFile(moduleFilePath, "export {};", { flag: "wx" });

      expect(
        resolveFileScenarioAdapterDirectory({
          moduleUrl: pathToFileURL(moduleFilePath).href,
        }),
      ).toBe(
        join(
          rootDirectory,
          "node_modules",
          ".pnpm",
          "definitely-fine@1.0.0",
          "node_modules",
          ".cache",
          "definitely-fine",
          "scenarios",
        ),
      );
    } finally {
      await rm(rootDirectory, { force: true, recursive: true });
    }
  });

  it("keeps symlinked node_modules package ancestry for default directory inference", async () => {
    const rootDirectory = await mkdtemp(
      join(tmpdir(), "definitely-fine-file-adapter-symlink-inference-"),
    );
    const realPackageRoot = join(rootDirectory, "packages", "definitely-fine");
    const realModuleFilePath = join(
      realPackageRoot,
      "dist",
      "file-scenario-adapter.js",
    );
    const symlinkedPackageRoot = join(
      rootDirectory,
      "node_modules",
      "definitely-fine",
    );
    const symlinkedModuleFilePath = join(
      symlinkedPackageRoot,
      "dist",
      "file-scenario-adapter.js",
    );

    try {
      await mkdir(dirname(realModuleFilePath), { recursive: true });
      await mkdir(dirname(symlinkedPackageRoot), { recursive: true });
      await writeFile(realModuleFilePath, "export {};", { flag: "wx" });
      await symlink(realPackageRoot, symlinkedPackageRoot);

      expect(
        resolveFileScenarioAdapterDirectory({
          moduleUrl: pathToFileURL(symlinkedModuleFilePath).href,
        }),
      ).toBe(
        join(
          rootDirectory,
          "node_modules",
          ".cache",
          "definitely-fine",
          "scenarios",
        ),
      );
    } finally {
      await rm(rootDirectory, { force: true, recursive: true });
    }
  });

  it("fails fast when default directory inference cannot find node_modules", async () => {
    const rootDirectory = await mkdtemp(
      join(tmpdir(), "definitely-fine-file-adapter-missing-node-modules-"),
    );
    const moduleFilePath = join(
      rootDirectory,
      "dist",
      "file-scenario-adapter.js",
    );

    try {
      await mkdir(dirname(moduleFilePath), { recursive: true });
      await writeFile(moduleFilePath, "export {};", { flag: "wx" });

      expect(() =>
        resolveFileScenarioAdapterDirectory({
          moduleUrl: pathToFileURL(moduleFilePath).href,
        }),
      ).toThrowError(
        `Could not infer the default file scenario adapter directory from ${realpathSync(moduleFilePath)}. Provide an explicit directory instead.`,
      );
    } finally {
      await rm(rootDirectory, { force: true, recursive: true });
    }
  });

  it("fails with a clear error when it cannot create the storage directory", async () => {
    const rootDirectory = await mkdtemp(
      join(tmpdir(), "definitely-fine-file-adapter-create-failure-"),
    );
    const blockingFilePath = join(rootDirectory, "blocked-parent");
    const directory = join(blockingFilePath, "scenarios");
    const adapter = createFileScenarioAdapter({ directory });
    const scenario = createSerializedScenario("scenario-create-failure");

    try {
      await writeFile(blockingFilePath, "not a directory", { flag: "wx" });

      await expect(adapter.saveScenario(scenario)).rejects.toThrowError(
        `Could not create the file scenario adapter directory at ${directory}.`,
      );
    } finally {
      await rm(rootDirectory, { force: true, recursive: true });
    }
  });

  it("fails with a clear error when it cannot write the scenario file", async () => {
    const directory = await mkdtemp(
      join(tmpdir(), "definitely-fine-file-adapter-write-failure-"),
    );
    const scenario = createSerializedScenario("scenario-write-failure");
    const adapter = createFileScenarioAdapter({ directory });
    const scenarioFilePath = join(directory, `${scenario.id}.json`);

    try {
      await mkdir(scenarioFilePath, { recursive: true });

      await expect(adapter.saveScenario(scenario)).rejects.toThrowError(
        `Could not write the file scenario adapter payload to ${scenarioFilePath}.`,
      );
    } finally {
      await rm(directory, { force: true, recursive: true });
    }
  });
});
