import type { IScenarioStorageAdapter } from "./services/interfaces/IScenarioStorageAdapter.js";

type ScenarioStorageSelectionInput = {
  adapter?: IScenarioStorageAdapter;
  directory?: string;
};

export type ScenarioStorageSelection =
  | {
      kind: "adapter";
      adapter: IScenarioStorageAdapter;
      directory?: string;
    }
  | {
      kind: "directory";
      directory: string;
    }
  | {
      kind: "missing";
    };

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
