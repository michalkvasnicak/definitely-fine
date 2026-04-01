import { mkdir, rm, writeFile } from "node:fs/promises";
import { randomUUID } from "node:crypto";

export {
  getRuntimeScenarioId,
  runWithRuntimeScenarioContext,
} from "./runtime-scenario-context.js";

import { getRuntimeScenarioId } from "./runtime-scenario-context.js";
import { createRuntimeTargetCounterScope } from "./runtime-matcher.js";
import { RuntimeConfigurationError } from "./runtime-errors.js";
import {
  createRuntimeScenarioLoader,
  getScenarioFilePath,
} from "./runtime-loader.js";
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

export type ScenarioOptions = {
  directory: string;
};

export type RuntimeOptions<TContract extends SutContract> = {
  enabled?: boolean;
  scenarioId?: string;
  directory: string;
  cache: RuntimeCacheOptions;
  errorFactories?: ErrorFactoryRegistry<TContract>;
};

type ScenarioBuilderContext<TContract extends SutContract> = {
  rules: SerializedRule[];
  scenario: ScenarioBuilder<TContract> | undefined;
};

function hasRuntimeFactory<TContract extends SutContract>(
  errorFactories: ErrorFactoryRegistry<TContract>,
  factoryName: string,
): factoryName is ContractErrorFactoryName<TContract> {
  return factoryName in errorFactories;
}

function createFactoryErrorResolver<TContract extends SutContract>(
  errorFactories: ErrorFactoryRegistry<TContract> | undefined,
): (factoryName: string, input: unknown) => Error {
  return function createFactoryError(
    factoryName: string,
    input: unknown,
  ): Error {
    if (!errorFactories || !hasRuntimeFactory(errorFactories, factoryName)) {
      throw new RuntimeConfigurationError(
        `No runtime error factory registered for "${factoryName}".`,
      );
    }

    const factory = errorFactories[factoryName];

    if (typeof factory !== "function") {
      throw new RuntimeConfigurationError(
        `No runtime error factory registered for "${factoryName}".`,
      );
    }

    return Reflect.apply(factory, undefined, [input]);
  };
}

async function saveSerializedScenario(
  options: ScenarioOptions,
  scenario: SerializedScenario,
): Promise<void> {
  await mkdir(options.directory, { recursive: true });
  await writeFile(
    getScenarioFilePath(options.directory, scenario.id),
    JSON.stringify(scenario, null, 2),
  );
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
 * @example
 * ```ts
 * import { createScenario } from "definitely-fine";
 *
 * const scenario = createScenario({ directory: ".definitely-fine" });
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
      await rm(getScenarioFilePath(options.directory, id), { force: true });
    },
  };

  return context.scenario;
}

/**
 * Creates a runtime that loads a persisted scenario and wraps implementations.
 *
 * @example
 * ```ts
 * import { createRuntime } from "definitely-fine";
 *
 * const runtime = createRuntime({
 *   directory: ".definitely-fine",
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
          cache: options.cache,
          directory: options.directory,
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
