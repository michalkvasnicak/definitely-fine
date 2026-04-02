import type { IScenarioStorageAdapter } from "./services/interfaces/IScenarioStorageAdapter.js";

import { RuntimeConfigurationError } from "./runtime-errors.js";

type ScenarioStorageSelectionInput = {
  /**
   * Explicit storage adapter to use for scenario persistence.
   */
  adapter?: IScenarioStorageAdapter | undefined;
  /**
   * Filesystem directory to use when resolving the built-in storage adapter.
   */
  directory?: string | undefined;
};

/**
 * Internal normalization result for runtime and scenario storage options.
 * @internal
 */
export type ScenarioStorageSelection =
  | {
      /**
       * Marks the selection as an explicit adapter.
       */
      kind: "adapter";
      /**
       * Adapter chosen for persistence operations.
       */
      adapter: IScenarioStorageAdapter;
    }
  | {
      /**
       * Marks the selection as a directory-backed configuration.
       */
      kind: "directory";
      /**
       * Directory path used to build the storage adapter.
       */
      directory: string;
    }
  | {
      /**
       * Marks the selection as the built-in default adapter.
       */
      kind: "default";
    };

/**
 * Normalizes storage options into an adapter, directory, or missing state.
 * @internal
 */
export function resolveScenarioStorageSelection(
  options: ScenarioStorageSelectionInput,
): ScenarioStorageSelection {
  if (options.adapter !== undefined && options.directory !== undefined) {
    throw new RuntimeConfigurationError(
      "A storage adapter and directory cannot be used together.",
    );
  }

  if (options.adapter) {
    return {
      kind: "adapter",
      adapter: options.adapter,
    };
  }

  if (options.directory !== undefined) {
    return {
      kind: "directory",
      directory: options.directory,
    };
  }

  return { kind: "default" };
}
