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

import type { IScenarioStorageAdapter } from "../interfaces/IScenarioStorageAdapter.js";
import { getScenarioFilePath } from "../utils/get-scenario-file-path.js";
import type { SerializedRule, SerializedScenario } from "../../types.js";

/**
 * Options for the built-in JSON scenario storage adapter.
 * @public
 */
export type JsonScenarioStorageAdapterOptions = {
  /**
   * Directory where scenario JSON files should be stored.
   */
  directory?: string;
};

type ResolveJsonScenarioStorageAdapterDirectoryOptions = {
  /**
   * Directory override for the resolved scenario storage location.
   */
  directory?: string;
  /**
   * Module URL used to locate the installed package root.
   */
  moduleUrl?: string;
};

function createJsonScenarioStorageAdapterError(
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

/**
 * Resolves the default directory used by the built-in JSON scenario adapter.
 * @public
 *
 * @example
 * ```ts
 * import { resolveJsonScenarioStorageAdapterDirectory } from "definitely-fine";
 *
 * const directory = resolveJsonScenarioStorageAdapterDirectory({
 *   directory: ".definitely-fine",
 * });
 * ```
 */
export function resolveJsonScenarioStorageAdapterDirectory(
  options: ResolveJsonScenarioStorageAdapterDirectoryOptions,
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
 * Persists scenarios as JSON files in a local directory.
 *
 * @example
 * ```ts
 * import { JsonScenarioStorageAdapter } from "definitely-fine";
 *
 * const adapter = new JsonScenarioStorageAdapter({
 *   directory: ".definitely-fine",
 * });
 * ```
 * @public
 */
export class JsonScenarioStorageAdapter implements IScenarioStorageAdapter {
  readonly directory: string;

  constructor(options: JsonScenarioStorageAdapterOptions = {}) {
    this.directory = resolveJsonScenarioStorageAdapterDirectory(options);
  }

  async deleteScenario(scenarioId: string): Promise<void> {
    await rm(getScenarioFilePath(this.directory, scenarioId), {
      force: true,
    });
  }

  describeScenarioLocation(scenarioId: string): string {
    return getScenarioFilePath(this.directory, scenarioId);
  }

  loadScenario(scenarioId: string): SerializedScenario | undefined {
    return loadSerializedScenario(
      scenarioId,
      getScenarioFilePath(this.directory, scenarioId),
    );
  }

  async saveScenario(scenario: SerializedScenario): Promise<void> {
    try {
      await mkdir(this.directory, { recursive: true });
    } catch (error) {
      throw createJsonScenarioStorageAdapterError(
        `Could not create the file scenario adapter directory at ${this.directory}.`,
        error,
      );
    }

    const scenarioFilePath = getScenarioFilePath(this.directory, scenario.id);

    try {
      await writeFile(scenarioFilePath, JSON.stringify(scenario, null, 2));
    } catch (error) {
      throw createJsonScenarioStorageAdapterError(
        `Could not write the file scenario adapter payload to ${scenarioFilePath}.`,
        error,
      );
    }
  }
}
