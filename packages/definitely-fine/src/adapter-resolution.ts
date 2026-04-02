import type { IScenarioStorageAdapter } from "./services/interfaces/IScenarioStorageAdapter.js";

type ScenarioStorageSelectionInput = {
  /**
   * Explicit storage adapter to use for scenario persistence.
   */
  adapter?: IScenarioStorageAdapter;
  /**
   * Filesystem directory to use when resolving the built-in storage adapter.
   */
  directory?: string;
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
      /**
       * Optional directory preserved alongside the adapter selection.
       */
      directory?: string;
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
       * Marks the selection as missing required storage configuration.
       */
      kind: "missing";
    };

/**
 * Normalizes storage options into an adapter, directory, or missing state.
 * @internal
 */
export function resolveScenarioStorageSelection(
  options: ScenarioStorageSelectionInput,
): ScenarioStorageSelection {
  if (options.adapter) {
    return {
      kind: "adapter",
      adapter: options.adapter,
      ...(options.directory === undefined
        ? {}
        : { directory: options.directory }),
    };
  }

  if (options.directory !== undefined) {
    return {
      kind: "directory",
      directory: options.directory,
    };
  }

  return { kind: "missing" };
}
