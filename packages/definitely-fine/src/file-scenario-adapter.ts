import { readFileSync, realpathSync, statSync } from "node:fs";
import { mkdir, rm, writeFile } from "node:fs/promises";
import {
  basename,
  dirname,
  isAbsolute,
  join,
  parse,
  relative,
} from "node:path";
import { fileURLToPath } from "node:url";

import { getScenarioFilePath } from "./runtime-loader.js";
import type {
  ScenarioAdapter,
  SerializedRule,
  SerializedScenario,
} from "./types.js";

export type FileScenarioAdapterOptions = {
  directory?: string;
};

type ResolveFileScenarioAdapterDirectoryOptions = {
  directory?: string;
  moduleUrl?: string;
};

function createFileScenarioAdapterError(
  message: string,
  cause: unknown,
): Error {
  return new Error(message, { cause });
}

function findNodeModulesDirectory(startPath: string): string | undefined {
  let currentPath = dirname(startPath);
  const { root } = parse(currentPath);

  while (currentPath !== root) {
    if (basename(currentPath) === "node_modules") {
      return currentPath;
    }

    currentPath = dirname(currentPath);
  }

  if (basename(currentPath) === "node_modules") {
    return currentPath;
  }

  return undefined;
}

function isDirectory(path: string): boolean {
  try {
    return statSync(path).isDirectory();
  } catch (_error) {
    return false;
  }
}

function findInstalledPackageNodeModulesDirectory(
  packageRootPath: string,
): string | undefined {
  let currentPath = process.cwd();
  const { root } = parse(currentPath);

  while (currentPath !== root) {
    const nodeModulesDirectory = join(currentPath, "node_modules");
    const installedPackageDirectory = join(
      nodeModulesDirectory,
      "definitely-fine",
    );

    if (
      isDirectory(installedPackageDirectory) &&
      realpathSync(installedPackageDirectory) === packageRootPath
    ) {
      return nodeModulesDirectory;
    }

    currentPath = dirname(currentPath);
  }

  const nodeModulesDirectory = join(currentPath, "node_modules");
  const installedPackageDirectory = join(
    nodeModulesDirectory,
    "definitely-fine",
  );

  if (
    isDirectory(installedPackageDirectory) &&
    realpathSync(installedPackageDirectory) === packageRootPath
  ) {
    return nodeModulesDirectory;
  }

  return undefined;
}

function isPathInsideDirectory(path: string, directory: string): boolean {
  const relativePath = relative(directory, path);

  return (
    relativePath === "" ||
    (!relativePath.startsWith("..") && !isAbsolute(relativePath))
  );
}

export function resolveFileScenarioAdapterDirectory(
  options: ResolveFileScenarioAdapterDirectoryOptions,
): string {
  if (options.directory !== undefined) {
    return options.directory;
  }

  const unresolvedModuleFilePath = fileURLToPath(
    options.moduleUrl ?? import.meta.url,
  );
  const symlinkedNodeModulesDirectory = findNodeModulesDirectory(
    unresolvedModuleFilePath,
  );

  if (symlinkedNodeModulesDirectory !== undefined) {
    return join(
      symlinkedNodeModulesDirectory,
      ".cache",
      "definitely-fine",
      "scenarios",
    );
  }

  const moduleFilePath = realpathSync(unresolvedModuleFilePath);
  const nodeModulesDirectory = findNodeModulesDirectory(moduleFilePath);

  if (nodeModulesDirectory !== undefined) {
    return join(nodeModulesDirectory, ".cache", "definitely-fine", "scenarios");
  }

  if (
    options.moduleUrl === undefined &&
    !isPathInsideDirectory(moduleFilePath, process.cwd())
  ) {
    const workingDirectoryNodeModulesDirectory =
      findInstalledPackageNodeModulesDirectory(
        dirname(dirname(moduleFilePath)),
      );

    if (workingDirectoryNodeModulesDirectory !== undefined) {
      return join(
        workingDirectoryNodeModulesDirectory,
        ".cache",
        "definitely-fine",
        "scenarios",
      );
    }
  }

  throw new Error(
    `Could not infer the default file scenario adapter directory from ${moduleFilePath}. Provide an explicit directory instead.`,
  );
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

function isValidIsoTimestamp(value: unknown): value is string {
  if (typeof value !== "string") {
    return false;
  }

  const parsed = new Date(value);

  return !Number.isNaN(parsed.valueOf()) && parsed.toISOString() === value;
}

function isSerializedTarget(value: unknown): value is SerializedRule["target"] {
  if (!isRecord(value) || typeof value.kind !== "string") {
    return false;
  }

  if (value.kind === "function") {
    return typeof value.function === "string";
  }

  if (value.kind === "service-method") {
    return (
      typeof value.service === "string" && typeof value.method === "string"
    );
  }

  return false;
}

function isSerializedAction(value: unknown): value is SerializedRule["action"] {
  if (!isRecord(value) || typeof value.kind !== "string") {
    return false;
  }

  if (value.kind === "return") {
    return "value" in value;
  }

  if (value.kind === "throw-message") {
    return typeof value.message === "string";
  }

  if (value.kind === "throw-factory") {
    return typeof value.factory === "string";
  }

  return false;
}

function isSerializedRule(value: unknown): value is SerializedRule {
  return (
    isRecord(value) &&
    typeof value.callNumber === "number" &&
    Number.isInteger(value.callNumber) &&
    value.callNumber > 0 &&
    isSerializedTarget(value.target) &&
    isSerializedAction(value.action)
  );
}

function isSerializedScenario(value: unknown): value is SerializedScenario {
  return (
    isRecord(value) &&
    typeof value.id === "string" &&
    value.version === 1 &&
    isValidIsoTimestamp(value.createdAt) &&
    Array.isArray(value.rules) &&
    value.rules.every((rule) => isSerializedRule(rule))
  );
}

function loadSerializedScenario(
  scenarioId: string,
  scenarioFilePath: string,
): SerializedScenario | undefined {
  let serializedScenarioText: string;

  try {
    serializedScenarioText = readFileSync(scenarioFilePath, "utf8");
  } catch (error) {
    if (isRecord(error) && "code" in error && error.code === "ENOENT") {
      return undefined;
    }

    throw error;
  }

  try {
    const parsedValue: unknown = JSON.parse(serializedScenarioText);

    if (!isSerializedScenario(parsedValue) || parsedValue.id !== scenarioId) {
      throw new Error(
        `Invalid persisted scenario data in ${scenarioFilePath}.`,
      );
    }

    return parsedValue;
  } catch (error) {
    if (
      error instanceof Error &&
      error.message ===
        `Invalid persisted scenario data in ${scenarioFilePath}.`
    ) {
      throw error;
    }

    throw new Error(`Invalid persisted scenario data in ${scenarioFilePath}.`, {
      cause: error,
    });
  }
}

/**
 * Creates the built-in file-backed scenario adapter.
 *
 * When no directory is provided, the adapter stores scenarios in the inferred
 * `node_modules/.cache/definitely-fine/scenarios` directory near the installed
 * package.
 *
 * @example
 * ```ts
 * import { createFileScenarioAdapter } from "definitely-fine";
 *
 * const explicitAdapter = createFileScenarioAdapter({ directory: ".definitely-fine" });
 * const defaultAdapter = createFileScenarioAdapter({});
 * ```
 */
export function createFileScenarioAdapter(
  options: FileScenarioAdapterOptions,
): ScenarioAdapter {
  const directory = resolveFileScenarioAdapterDirectory(options);

  return {
    async deleteScenario(scenarioId: string): Promise<void> {
      await rm(getScenarioFilePath(directory, scenarioId), {
        force: true,
      });
    },
    describeScenarioLocation(scenarioId: string): string {
      return getScenarioFilePath(directory, scenarioId);
    },
    loadScenario(scenarioId: string): SerializedScenario | undefined {
      return loadSerializedScenario(
        scenarioId,
        getScenarioFilePath(directory, scenarioId),
      );
    },
    async saveScenario(scenario: SerializedScenario): Promise<void> {
      try {
        await mkdir(directory, { recursive: true });
      } catch (error) {
        throw createFileScenarioAdapterError(
          `Could not create the file scenario adapter directory at ${directory}.`,
          error,
        );
      }

      const scenarioFilePath = getScenarioFilePath(directory, scenario.id);

      try {
        await writeFile(scenarioFilePath, JSON.stringify(scenario, null, 2));
      } catch (error) {
        throw createFileScenarioAdapterError(
          `Could not write the file scenario adapter payload to ${scenarioFilePath}.`,
          error,
        );
      }
    },
  };
}
