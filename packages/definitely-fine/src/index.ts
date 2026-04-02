export {
  getRuntimeScenarioId,
  runWithRuntimeScenarioContext,
} from "./runtime-scenario-context.js";
export {
  JsonScenarioStorageAdapter,
  resolveJsonScenarioStorageAdapterDirectory,
} from "./services/impls/JsonScenarioStorageAdapter.js";
export type { JsonScenarioStorageAdapterOptions } from "./services/impls/JsonScenarioStorageAdapter.js";
export type { RuntimeCacheOptions } from "./services/impls/RuntimeScenarioCacheService.js";
export type { IScenarioStorageAdapter } from "./services/interfaces/IScenarioStorageAdapter.js";

import { resolveScenarioStorageSelection } from "./adapter-resolution.js";
import { JsonScenarioStorageAdapter } from "./services/impls/JsonScenarioStorageAdapter.js";
import { RuntimeErrorFactory } from "./services/impls/RuntimeErrorFactory.js";
import { RuntimeScenarioCacheService } from "./services/impls/RuntimeScenarioCacheService.js";
import { RuntimeScenarioLoaderService } from "./services/impls/RuntimeScenarioLoaderService.js";
import { ScenarioBuilderService } from "./services/impls/ScenarioBuilderService.js";
import {
  createWrappedAsyncFunction,
  createWrappedService,
  createWrappedSyncFunction,
} from "./runtime-wrappers.js";
import type {
  ContractFunction,
  ContractFunctionName,
  ContractServiceMethod,
  ContractServiceMethodName,
  ContractServiceName,
  ErrorFactoryRegistry,
  Runtime,
  ScenarioBuilder,
  SutContract,
} from "./types.js";
import type { RuntimeCacheOptions } from "./services/impls/RuntimeScenarioCacheService.js";
import type { IScenarioStorageAdapter } from "./services/interfaces/IScenarioStorageAdapter.js";
import { getRuntimeScenarioId } from "./runtime-scenario-context.js";

export { RuntimeConfigurationError } from "./runtime-errors.js";

export type {
  ContractErrorFactoryArguments,
  ContractErrorFactory,
  ContractErrorFactoryInput,
  ContractErrorFactoryName,
  ContractFunction,
  ContractFunctionName,
  ContractFunctionReturnValue,
  ContractServiceMethod,
  ContractServiceMethodName,
  ContractServiceMethodReturnValue,
  ContractServiceName,
  ErrorFactoryContracts,
  ErrorFactoryRegistry,
  FunctionContracts,
  Runtime,
  RuntimeScenarioContext,
  ScenarioActionBuilder,
  ScenarioBuilder,
  ScenarioFunctionRuleBuilder,
  ScenarioServiceMethodRuleBuilder,
  ScenarioServiceRuleBuilder,
  SerializedAction,
  SerializedRule,
  SerializedScenario,
  SerializedTarget,
  ServiceContract,
  ServiceContracts,
  SutContract,
  UnknownFunction,
} from "./types.js";

/**
 * Storage options for persisting scenarios.
 *
 * Pass an explicit `adapter` to route persistence through custom storage, or a
 * `directory` to keep using the built-in file adapter behavior.
 *
 * @example
 * ```ts
 * import {
 *   JsonScenarioStorageAdapter,
 *   createScenario,
 *   type IScenarioStorageAdapter,
 * } from "definitely-fine";
 *
 * const customAdapter: IScenarioStorageAdapter = {
 *   async deleteScenario(_scenarioId) {},
 *   loadScenario(_scenarioId) {
 *     return undefined;
 *   },
 *   async saveScenario(_scenario) {},
 * };
 *
 * createScenario({
 *   adapter: new JsonScenarioStorageAdapter({}),
 * });
 *
 * createScenario({
 *   adapter: customAdapter,
 * });
 * ```
 * @public
 */
export type ScenarioOptions =
  | {
      /**
       * Omit storage options to use the built-in JSON adapter with its inferred default directory.
       */
      adapter?: never;
      /**
       * Omit storage options to use the built-in JSON adapter with its inferred default directory.
       */
      directory?: never;
    }
  | {
      /**
       * Directory where the scenario should be saved.
       */
      directory: string;
      /**
       * Explicit adapters cannot be combined with a directory.
       */
      adapter?: never;
    }
  | {
      /**
       * Custom adapter used to persist the scenario.
       */
      adapter: IScenarioStorageAdapter;
      /**
       * Explicit adapters cannot be combined with a directory.
       */
      directory?: never;
    };

type RuntimeOptionsBase<TContract extends SutContract> = {
  /**
   * Enables or disables runtime interception for the wrapped target.
   */
  enabled?: boolean;
  /**
   * Cache retention for loaded scenario documents.
   */
  cache?: RuntimeCacheOptions;
  /**
   * Error factories available to `throwsFactory()` rules.
   */
  errorFactories?: ErrorFactoryRegistry<TContract>;
};

/**
 * Storage and cache options for loading persisted scenarios into a runtime.
 *
 * @example
 * ```ts
 * import {
 *   JsonScenarioStorageAdapter,
 *   createRuntime,
 *   type IScenarioStorageAdapter,
 * } from "definitely-fine";
 *
 * const customAdapter: IScenarioStorageAdapter = {
 *   async deleteScenario(_scenarioId) {},
 *   loadScenario(_scenarioId) {
 *     return undefined;
 *   },
 *   async saveScenario(_scenario) {},
 * };
 *
 * createRuntime({
 *   adapter: new JsonScenarioStorageAdapter({}),
 * });
 *
 * createRuntime({
 *   adapter: customAdapter,
 * });
 * ```
 * @public
 */
export type RuntimeOptions<TContract extends SutContract> =
  RuntimeOptionsBase<TContract> &
    (
      | {
          /**
           * Omit storage options to use the built-in JSON adapter with its inferred default directory.
           */
          adapter?: never;
          /**
           * Omit storage options to use the built-in JSON adapter with its inferred default directory.
           */
          directory?: never;
        }
      | {
          /**
           * Directory where persisted scenarios should be loaded from.
           */
          directory: string;
          /**
           * Explicit adapters cannot be combined with a directory.
           */
          adapter?: never;
        }
      | {
          /**
           * Custom adapter used to load persisted scenarios.
           */
          adapter: IScenarioStorageAdapter;
          /**
           * Explicit adapters cannot be combined with a directory.
           */
          directory?: never;
        }
    );

function resolveScenarioStorageAdapter(
  options: ScenarioOptions = {},
): IScenarioStorageAdapter {
  const storageSelection = resolveScenarioStorageSelection({
    adapter: "adapter" in options ? options.adapter : undefined,
    directory: "directory" in options ? options.directory : undefined,
  });

  return storageSelection.kind === "adapter"
    ? storageSelection.adapter
    : new JsonScenarioStorageAdapter(
        storageSelection.kind === "directory"
          ? {
              directory: storageSelection.directory,
            }
          : {},
      );
}

/**
 * Creates a scenario builder that records interception rules and persists them as JSON.
 *
 * @public
 *
 * @example
 * ```ts
 * import { JsonScenarioStorageAdapter, createScenario } from "definitely-fine";
 *
 * const scenario = createScenario({
 *   adapter: new JsonScenarioStorageAdapter({}),
 * });
 *
 * scenario.fn("fetchUser").onCall(1).returns({ id: "user-1" });
 * await scenario.save();
 * ```
 */
export function createScenario<TContract extends SutContract>(
  options: ScenarioOptions = {},
): ScenarioBuilder<TContract> {
  const adapter = resolveScenarioStorageAdapter(options);

  return new ScenarioBuilderService<TContract>(adapter);
}

/**
 * Creates a runtime that loads a persisted scenario and wraps implementations.
 *
 * @public
 *
 * @example
 * ```ts
 * import { createRuntime, type IScenarioStorageAdapter } from "definitely-fine";
 *
 * const customAdapter: IScenarioStorageAdapter = {
 *   async deleteScenario(_scenarioId) {},
 *   loadScenario(_scenarioId) {
 *     return undefined;
 *   },
 *   async saveScenario(_scenario) {},
 * };
 *
 * const runtime = createRuntime({
 *   adapter: customAdapter,
 *   errorFactories: {},
 * });
 *
 * const wrappedFetchUser = runtime.wrapAsyncFunction("fetchUser", fetchUser);
 * ```
 */
export function createRuntime<TContract extends SutContract>(
  options: RuntimeOptions<TContract> = {},
): Runtime<TContract> {
  if (options.enabled === false) {
    return {
      wrapSyncFunction(_name, implementation) {
        return implementation;
      },
      wrapAsyncFunction(_name, implementation) {
        return implementation;
      },
      wrapSyncServiceMethod(_service, _method, implementation) {
        return implementation;
      },
      wrapAsyncServiceMethod(_service, _method, implementation) {
        return implementation;
      },
      wrapSyncService(_service, implementation) {
        return implementation;
      },
      wrapAsyncService(_service, implementation) {
        return implementation;
      },
    };
  }

  const storageSelection = resolveScenarioStorageSelection({
    adapter: "adapter" in options ? options.adapter : undefined,
    directory: "directory" in options ? options.directory : undefined,
  });

  const adapter =
    storageSelection.kind === "adapter"
      ? storageSelection.adapter
      : new JsonScenarioStorageAdapter(
          storageSelection.kind === "directory"
            ? {
                directory: storageSelection.directory,
              }
            : {},
        );

  const runtimeErrorFactory = new RuntimeErrorFactory(options.errorFactories);
  const cacheService = new RuntimeScenarioCacheService(options.cache);
  const runtimeScenarioLoaderService = new RuntimeScenarioLoaderService({
    adapter,
    cacheService,
    resolveScenarioId: getRuntimeScenarioId,
  });

  return {
    wrapSyncFunction<TFunctionName extends ContractFunctionName<TContract>>(
      name: TFunctionName,
      implementation: ContractFunction<TContract, TFunctionName>,
    ): ContractFunction<TContract, TFunctionName> {
      return createWrappedSyncFunction(implementation, {
        runtimeErrorFactory,
        runtimeScenarioLoaderService,
        target: { kind: "function", function: name },
      });
    },
    wrapAsyncFunction<TFunctionName extends ContractFunctionName<TContract>>(
      name: TFunctionName,
      implementation: ContractFunction<TContract, TFunctionName>,
    ): ContractFunction<TContract, TFunctionName> {
      return createWrappedAsyncFunction(implementation, {
        runtimeErrorFactory,
        runtimeScenarioLoaderService,
        target: { kind: "function", function: name },
      });
    },
    wrapSyncServiceMethod<
      TServiceName extends ContractServiceName<TContract>,
      TMethodName extends ContractServiceMethodName<TContract, TServiceName>,
    >(
      service: TServiceName,
      method: TMethodName,
      implementation: ContractServiceMethod<
        TContract,
        TServiceName,
        TMethodName
      >,
    ): ContractServiceMethod<TContract, TServiceName, TMethodName> {
      return createWrappedSyncFunction(implementation, {
        runtimeErrorFactory,
        runtimeScenarioLoaderService,
        target: { kind: "service-method", method, service },
      });
    },
    wrapAsyncServiceMethod<
      TServiceName extends ContractServiceName<TContract>,
      TMethodName extends ContractServiceMethodName<TContract, TServiceName>,
    >(
      service: TServiceName,
      method: TMethodName,
      implementation: ContractServiceMethod<
        TContract,
        TServiceName,
        TMethodName
      >,
    ): ContractServiceMethod<TContract, TServiceName, TMethodName> {
      return createWrappedAsyncFunction(implementation, {
        runtimeErrorFactory,
        runtimeScenarioLoaderService,
        target: { kind: "service-method", method, service },
      });
    },
    wrapSyncService<TServiceName extends ContractServiceName<TContract>>(
      service: TServiceName,
      implementation: TContract["services"][TServiceName],
    ): TContract["services"][TServiceName] {
      return createWrappedService({
        implementation,
        createWrapper: createWrappedSyncFunction,
        runtimeErrorFactory,
        service,
        runtimeScenarioLoaderService,
      });
    },
    wrapAsyncService<TServiceName extends ContractServiceName<TContract>>(
      service: TServiceName,
      implementation: TContract["services"][TServiceName],
    ): TContract["services"][TServiceName] {
      return createWrappedService({
        implementation,
        createWrapper: createWrappedAsyncFunction,
        runtimeErrorFactory,
        service,
        runtimeScenarioLoaderService,
      });
    },
  };
}
