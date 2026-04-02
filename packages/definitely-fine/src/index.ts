import { randomUUID } from "node:crypto";

export {
  getRuntimeScenarioId,
  runWithRuntimeScenarioContext,
} from "./runtime-scenario-context.js";
export {
  JsonScenarioStorageAdapter,
  resolveJsonScenarioStorageAdapterDirectory,
} from "./services/impls/JsonScenarioStorageAdapter.js";
export type { JsonScenarioStorageAdapterOptions } from "./services/impls/JsonScenarioStorageAdapter.js";
export type { IScenarioStorageAdapter } from "./services/interfaces/IScenarioStorageAdapter.js";

import { getRuntimeScenarioId } from "./runtime-scenario-context.js";
import { resolveScenarioStorageSelection } from "./adapter-resolution.js";
import { JsonScenarioStorageAdapter } from "./services/impls/JsonScenarioStorageAdapter.js";
import { createRuntimeTargetCounterScope } from "./runtime-matcher.js";
import { RuntimeConfigurationError } from "./runtime-errors.js";
import { createFactoryErrorResolver } from "./runtime-factory-errors.js";
import { createRuntimeScenarioLoader } from "./runtime-loader.js";
import {
  createRuntimeWrappedFunction,
  createWrappedAsyncFunction,
  createWrappedService,
  createWrappedSyncFunction,
} from "./runtime-wrappers.js";
import type {
  ContractFunction,
  ContractErrorFactoryArguments,
  ContractErrorFactoryName,
  ContractFunctionName,
  ContractFunctionReturnValue,
  ContractServiceMethod,
  ContractServiceMethodName,
  ContractServiceMethodReturnValue,
  ContractServiceName,
  ErrorFactoryRegistry,
  Runtime,
  RuntimeCacheOptions,
  ScenarioActionBuilder,
  ScenarioBuilder,
  ScenarioFunctionRuleBuilder,
  ScenarioServiceMethodRuleBuilder,
  ScenarioServiceRuleBuilder,
  SerializedRule,
  SerializedScenario,
  SerializedTarget,
  SutContract,
} from "./types.js";
import type { IScenarioStorageAdapter } from "./services/interfaces/IScenarioStorageAdapter.js";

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
  RuntimeCacheOptions,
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
       * Directory where the scenario should be saved.
       */
      directory: string;
      /**
       * Optional custom adapter that overrides directory-based storage.
       */
      adapter?: IScenarioStorageAdapter;
    }
  | {
      /**
       * Custom adapter used to persist the scenario.
       */
      adapter: IScenarioStorageAdapter;
      /**
       * Optional directory forwarded to adapters that can use it.
       */
      directory?: string;
    };

type RuntimeOptionsBase<TContract extends SutContract> = {
  /**
   * Enables or disables runtime interception for the wrapped target.
   */
  enabled?: boolean;
  /**
   * Fixed scenario id to load instead of reading from async context.
   */
  scenarioId?: string;
  /**
   * Cache policy for loaded scenario documents.
   */
  cache: RuntimeCacheOptions;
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
 *   cache: { policy: "cache-forever" },
 * });
 *
 * createRuntime({
 *   adapter: customAdapter,
 *   cache: { policy: "cache-forever" },
 * });
 * ```
 * @public
 */
export type RuntimeOptions<TContract extends SutContract> =
  RuntimeOptionsBase<TContract> &
    (
      | {
          /**
           * Directory where persisted scenarios should be loaded from.
           */
          directory: string;
          /**
           * Optional custom adapter that overrides directory-based loading.
           */
          adapter?: IScenarioStorageAdapter;
        }
      | {
          /**
           * Custom adapter used to load persisted scenarios.
           */
          adapter: IScenarioStorageAdapter;
          /**
           * Optional directory forwarded to adapters that can use it.
           */
          directory?: string;
        }
    );

type ScenarioBuilderContext<TContract extends SutContract> = {
  /**
   * Serialized rules accumulated for the in-progress scenario.
   */
  rules: SerializedRule[];
  /**
   * Active scenario builder instance exposed to fluent callbacks.
   */
  scenario: ScenarioBuilder<TContract> | undefined;
};

async function saveSerializedScenario(
  options: ScenarioOptions,
  scenario: SerializedScenario,
): Promise<void> {
  const storageSelection = resolveScenarioStorageSelection(options);

  if (storageSelection.kind === "missing") {
    throw new RuntimeConfigurationError(
      "A scenario directory or scenario adapter is required.",
    );
  }

  const adapter =
    storageSelection.kind === "adapter"
      ? storageSelection.adapter
      : new JsonScenarioStorageAdapter({
          directory: storageSelection.directory,
        });

  await adapter.saveScenario(scenario);
}

async function deleteSerializedScenario(
  options: ScenarioOptions,
  scenarioId: string,
): Promise<void> {
  const storageSelection = resolveScenarioStorageSelection(options);

  if (storageSelection.kind === "missing") {
    throw new RuntimeConfigurationError(
      "A scenario directory or scenario adapter is required.",
    );
  }

  const adapter =
    storageSelection.kind === "adapter"
      ? storageSelection.adapter
      : new JsonScenarioStorageAdapter({
          directory: storageSelection.directory,
        });

  await adapter.deleteScenario(scenarioId);
}

function isSameSerializedTarget(
  left: SerializedTarget,
  right: SerializedTarget,
): boolean {
  if (left.kind !== right.kind) {
    return false;
  }

  if (left.kind === "function" && right.kind === "function") {
    return left.function === right.function;
  }

  if (left.kind === "service-method" && right.kind === "service-method") {
    return left.service === right.service && left.method === right.method;
  }

  return false;
}

function formatSerializedTarget(target: SerializedTarget): string {
  if (target.kind === "function") {
    return `function ${target.function}`;
  }

  return `service method ${target.service}.${target.method}`;
}

function createActionBuilder<TContract extends SutContract, TReturnValue>(
  context: ScenarioBuilderContext<TContract>,
  target: SerializedTarget,
  callNumber: number,
): ScenarioActionBuilder<TContract, TReturnValue> {
  function pushRuleAndReturnBuilder(
    action: SerializedRule["action"],
  ): ScenarioBuilder<TContract> {
    const duplicateRule = context.rules.find((rule) => {
      return (
        rule.callNumber === callNumber &&
        isSameSerializedTarget(rule.target, target)
      );
    });

    if (duplicateRule) {
      throw new Error(
        `Duplicate scenario rule for ${formatSerializedTarget(target)} on call ${callNumber}.`,
      );
    }

    context.rules.push({ action, callNumber, target });

    if (!context.scenario) {
      throw new Error("scenario builder reference is not initialized");
    }

    return context.scenario;
  }

  return {
    returns(value: TReturnValue): ScenarioBuilder<TContract> {
      return pushRuleAndReturnBuilder({ kind: "return", value });
    },
    throwsMessage(message: string): ScenarioBuilder<TContract> {
      return pushRuleAndReturnBuilder({ kind: "throw-message", message });
    },
    throwsFactory<TFactoryName extends ContractErrorFactoryName<TContract>>(
      factory: TFactoryName,
      ...args: ContractErrorFactoryArguments<TContract, TFactoryName>
    ): ScenarioBuilder<TContract> {
      const [input] = args;

      return pushRuleAndReturnBuilder({
        kind: "throw-factory",
        factory,
        input,
      });
    },
  };
}

function createScenarioServiceMethodRuleBuilder<
  TContract extends SutContract,
  TServiceName extends ContractServiceName<TContract>,
  TMethodName extends ContractServiceMethodName<TContract, TServiceName>,
>(
  context: ScenarioBuilderContext<TContract>,
  service: TServiceName,
  method: TMethodName,
): ScenarioServiceMethodRuleBuilder<TContract, TServiceName, TMethodName> {
  return {
    onCall(
      callNumber: number,
    ): ScenarioActionBuilder<
      TContract,
      ContractServiceMethodReturnValue<TContract, TServiceName, TMethodName>
    > {
      return createActionBuilder<
        TContract,
        ContractServiceMethodReturnValue<TContract, TServiceName, TMethodName>
      >(context, { kind: "service-method", method, service }, callNumber);
    },
  };
}

function createScenarioServiceRuleBuilder<
  TContract extends SutContract,
  TServiceName extends ContractServiceName<TContract>,
>(
  context: ScenarioBuilderContext<TContract>,
  service: TServiceName,
): ScenarioServiceRuleBuilder<TContract, TServiceName> {
  return {
    method<
      TMethodName extends ContractServiceMethodName<TContract, TServiceName>,
    >(
      method: TMethodName,
    ): ScenarioServiceMethodRuleBuilder<TContract, TServiceName, TMethodName> {
      return createScenarioServiceMethodRuleBuilder(context, service, method);
    },
  };
}

function createScenarioFunctionRuleBuilder<
  TContract extends SutContract,
  TFunctionName extends ContractFunctionName<TContract>,
>(
  context: ScenarioBuilderContext<TContract>,
  fn: TFunctionName,
): ScenarioFunctionRuleBuilder<TContract, TFunctionName> {
  return {
    onCall(
      callNumber: number,
    ): ScenarioActionBuilder<
      TContract,
      ContractFunctionReturnValue<TContract, TFunctionName>
    > {
      return createActionBuilder<
        TContract,
        ContractFunctionReturnValue<TContract, TFunctionName>
      >(context, { kind: "function", function: fn }, callNumber);
    },
  };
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
  options: ScenarioOptions,
): ScenarioBuilder<TContract> {
  const id = randomUUID();
  const createdAt = new Date().toISOString();
  const context: ScenarioBuilderContext<TContract> = {
    rules: [],
    scenario: undefined,
  };

  context.scenario = {
    id,
    service<TServiceName extends ContractServiceName<TContract>>(
      service: TServiceName,
    ): ScenarioServiceRuleBuilder<TContract, TServiceName> {
      return createScenarioServiceRuleBuilder(context, service);
    },
    fn<TFunctionName extends ContractFunctionName<TContract>>(
      fn: TFunctionName,
    ): ScenarioFunctionRuleBuilder<TContract, TFunctionName> {
      return createScenarioFunctionRuleBuilder(context, fn);
    },
    async save(): Promise<void> {
      await saveSerializedScenario(options, {
        id,
        version: 1,
        createdAt,
        rules: context.rules,
      });
    },
    async dispose(): Promise<void> {
      await deleteSerializedScenario(options, id);
    },
  };

  return context.scenario;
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
 *   cache: { policy: "cache-forever" },
 *   errorFactories: {},
 * });
 *
 * const wrappedFetchUser = runtime.wrapAsyncFunction("fetchUser", fetchUser);
 * ```
 */
export function createRuntime<TContract extends SutContract>(
  options: RuntimeOptions<TContract>,
): Runtime<TContract> {
  const storageSelection = resolveScenarioStorageSelection(options);

  if (storageSelection.kind === "missing") {
    throw new RuntimeConfigurationError(
      "A runtime directory or scenario adapter is required.",
    );
  }

  const adapter =
    storageSelection.kind === "adapter"
      ? storageSelection.adapter
      : new JsonScenarioStorageAdapter({
          directory: storageSelection.directory,
        });

  const hasStaticScenarioId = options.scenarioId !== undefined;
  const counterScope = createRuntimeTargetCounterScope();
  const createFactoryError = createFactoryErrorResolver(options.errorFactories);
  const resolveScenarioId = (): string | undefined => {
    return options.scenarioId ?? getRuntimeScenarioId();
  };
  const loadRuntimeScenario =
    options.enabled === false
      ? undefined
      : createRuntimeScenarioLoader({
          adapter,
          cache: options.cache,
          ...(options.errorFactories === undefined
            ? {}
            : { errorFactories: options.errorFactories }),
        });

  if (hasStaticScenarioId) {
    loadRuntimeScenario?.(options.scenarioId);
  }

  return {
    wrapSyncFunction<TFunctionName extends ContractFunctionName<TContract>>(
      name: TFunctionName,
      implementation: ContractFunction<TContract, TFunctionName>,
    ): ContractFunction<TContract, TFunctionName> {
      return createRuntimeWrappedFunction({
        implementation,
        createWrapper: createWrappedSyncFunction,
        createFactoryError,
        counterScope,
        hasStaticScenarioId,
        resolveScenarioId,
        loadRuntimeScenario,
        target: { kind: "function", function: name },
      });
    },
    wrapAsyncFunction<TFunctionName extends ContractFunctionName<TContract>>(
      name: TFunctionName,
      implementation: ContractFunction<TContract, TFunctionName>,
    ): ContractFunction<TContract, TFunctionName> {
      return createRuntimeWrappedFunction({
        implementation,
        createWrapper: createWrappedAsyncFunction,
        createFactoryError,
        counterScope,
        hasStaticScenarioId,
        resolveScenarioId,
        loadRuntimeScenario,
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
      return createRuntimeWrappedFunction({
        implementation,
        createWrapper: createWrappedSyncFunction,
        createFactoryError,
        counterScope,
        hasStaticScenarioId,
        resolveScenarioId,
        loadRuntimeScenario,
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
      return createRuntimeWrappedFunction({
        implementation,
        createWrapper: createWrappedAsyncFunction,
        createFactoryError,
        counterScope,
        hasStaticScenarioId,
        resolveScenarioId,
        loadRuntimeScenario,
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
        createFactoryError,
        counterScope,
        hasStaticScenarioId,
        resolveScenarioId,
        service,
        loadRuntimeScenario,
      });
    },
    wrapAsyncService<TServiceName extends ContractServiceName<TContract>>(
      service: TServiceName,
      implementation: TContract["services"][TServiceName],
    ): TContract["services"][TServiceName] {
      return createWrappedService({
        implementation,
        createWrapper: createWrappedAsyncFunction,
        createFactoryError,
        counterScope,
        hasStaticScenarioId,
        resolveScenarioId,
        service,
        loadRuntimeScenario,
      });
    },
  };
}
