import {
  JsonScenarioStorageAdapter,
  resolveJsonScenarioStorageAdapterDirectory,
  type JsonScenarioStorageAdapterOptions,
} from "./services/impls/JsonScenarioStorageAdapter.js";
import type { IScenarioStorageAdapter } from "./services/interfaces/IScenarioStorageAdapter.js";

export type FileScenarioAdapterOptions = {
  directory?: string;
};

export function resolveFileScenarioAdapterDirectory(
  options: JsonScenarioStorageAdapterOptions & { moduleUrl?: string },
): string {
  return resolveJsonScenarioStorageAdapterDirectory(options);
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
): IScenarioStorageAdapter {
  return new JsonScenarioStorageAdapter(options);
}
