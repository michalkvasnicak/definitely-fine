/**
 * Generic callable shape used throughout definitely-fine contracts.
 * @public
 */
export type UnknownFunction = (...args: never[]) => unknown;

/**
 * Contract shape for a named service whose values are callable methods.
 * @public
 */
export type ServiceContract = Record<string, UnknownFunction>;

/**
 * Map of named services available to a system under test.
 * @public
 */
export type ServiceContracts = Record<string, ServiceContract>;

/**
 * Map of named top-level functions available to a system under test.
 * @public
 */
export type FunctionContracts = Record<string, UnknownFunction>;

/**
 * Map of named error factory functions available to a runtime.
 * @public
 */
export type ErrorFactoryContracts = Record<string, UnknownFunction>;

/**
 * Full contract definition for services, functions, and error factories.
 * @public
 */
export type SutContract = {
  services: ServiceContracts;
  functions: FunctionContracts;
  errors: ErrorFactoryContracts;
};

/**
 * Union of valid service names from a contract.
 * @public
 */
export type ContractServiceName<TContract extends SutContract> = Extract<
  keyof TContract["services"],
  string
>;

/**
 * Union of valid function names from a contract.
 * @public
 */
export type ContractFunctionName<TContract extends SutContract> = Extract<
  keyof TContract["functions"],
  string
>;

/**
 * Union of valid error factory names from a contract.
 * @public
 */
export type ContractErrorFactoryName<TContract extends SutContract> = Extract<
  keyof TContract["errors"],
  string
>;

/**
 * Union of valid method names for a service in a contract.
 * @public
 */
export type ContractServiceMethodName<
  TContract extends SutContract,
  TServiceName extends ContractServiceName<TContract>,
> = Extract<keyof TContract["services"][TServiceName], string>;

/**
 * Function type for a named contract function.
 * @public
 */
export type ContractFunction<
  TContract extends SutContract,
  TFunctionName extends ContractFunctionName<TContract>,
> = TContract["functions"][TFunctionName];

type SyncServiceMethodName<TService extends ServiceContract> = Extract<
  {
    [TMethodName in keyof TService]: TService[TMethodName] extends (
      ...args: infer _Args
    ) => PromiseLike<unknown>
      ? never
      : TMethodName;
  }[keyof TService],
  string
>;

type AsyncServiceMethodName<TService extends ServiceContract> = Extract<
  {
    [TMethodName in keyof TService]: TService[TMethodName] extends (
      ...args: infer _Args
    ) => PromiseLike<unknown>
      ? TMethodName
      : never;
  }[keyof TService],
  string
>;

type SyncContractFunctionName<TContract extends SutContract> = Extract<
  {
    [TFunctionName in keyof TContract["functions"]]: TContract["functions"][TFunctionName] extends (
      ...args: infer _Args
    ) => PromiseLike<unknown>
      ? never
      : TFunctionName;
  }[keyof TContract["functions"]],
  string
>;

type AsyncContractFunctionName<TContract extends SutContract> = Extract<
  {
    [TFunctionName in keyof TContract["functions"]]: TContract["functions"][TFunctionName] extends (
      ...args: infer _Args
    ) => PromiseLike<unknown>
      ? TFunctionName
      : never;
  }[keyof TContract["functions"]],
  string
>;

/**
 * Method type for a named service method in a contract.
 * @public
 */
export type ContractServiceMethod<
  TContract extends SutContract,
  TServiceName extends ContractServiceName<TContract>,
  TMethodName extends ContractServiceMethodName<TContract, TServiceName>,
> = TContract["services"][TServiceName][TMethodName];

type SyncContractServiceMethodName<
  TContract extends SutContract,
  TServiceName extends ContractServiceName<TContract>,
> = SyncServiceMethodName<TContract["services"][TServiceName]>;

type AsyncContractServiceMethodName<
  TContract extends SutContract,
  TServiceName extends ContractServiceName<TContract>,
> = AsyncServiceMethodName<TContract["services"][TServiceName]>;

type SyncContractServiceName<TContract extends SutContract> = Extract<
  {
    [TServiceName in keyof TContract["services"]]: AsyncServiceMethodName<
      TContract["services"][TServiceName]
    > extends never
      ? TServiceName
      : never;
  }[keyof TContract["services"]],
  string
>;

type AsyncContractServiceName<TContract extends SutContract> = Extract<
  {
    [TServiceName in keyof TContract["services"]]: SyncServiceMethodName<
      TContract["services"][TServiceName]
    > extends never
      ? TServiceName
      : never;
  }[keyof TContract["services"]],
  string
>;

/**
 * Error factory type for a named contract factory.
 * @public
 */
export type ContractErrorFactory<
  TContract extends SutContract,
  TFactoryName extends ContractErrorFactoryName<TContract>,
> = TContract["errors"][TFactoryName];

/**
 * Resolved return value for a named contract function.
 * @public
 */
export type ContractFunctionReturnValue<
  TContract extends SutContract,
  TFunctionName extends ContractFunctionName<TContract>,
> = Awaited<ReturnType<ContractFunction<TContract, TFunctionName>>>;

/**
 * Resolved return value for a named contract service method.
 * @public
 */
export type ContractServiceMethodReturnValue<
  TContract extends SutContract,
  TServiceName extends ContractServiceName<TContract>,
  TMethodName extends ContractServiceMethodName<TContract, TServiceName>,
> = Awaited<
  ReturnType<ContractServiceMethod<TContract, TServiceName, TMethodName>>
>;

/**
 * First input argument accepted by a named contract error factory.
 * @public
 */
export type ContractErrorFactoryInput<
  TContract extends SutContract,
  TFactoryName extends ContractErrorFactoryName<TContract>,
> = Parameters<ContractErrorFactory<TContract, TFactoryName>>[0];

type ContractErrorFactoryParameters<
  TContract extends SutContract,
  TFactoryName extends ContractErrorFactoryName<TContract>,
> = Parameters<ContractErrorFactory<TContract, TFactoryName>>;

/**
 * Tuple form accepted when configuring a thrown error factory action.
 * @public
 */
export type ContractErrorFactoryArguments<
  TContract extends SutContract,
  TFactoryName extends ContractErrorFactoryName<TContract>,
> = ContractErrorFactoryParameters<TContract, TFactoryName>["length"] extends 0
  ? []
  : 0 extends ContractErrorFactoryParameters<TContract, TFactoryName>["length"]
    ? [input?: ContractErrorFactoryInput<TContract, TFactoryName>]
    : [input: ContractErrorFactoryInput<TContract, TFactoryName>];

/**
 * Serialized identifier for a wrapped function or service method target.
 * @public
 */
export type SerializedTarget =
  | { kind: "service-method"; service: string; method: string }
  | { kind: "function"; function: string };

/**
 * Serialized scenario action executed when a rule matches.
 * @public
 */
export type SerializedAction =
  | { kind: "return"; value: unknown }
  | { kind: "throw-message"; message: string }
  | { kind: "throw-factory"; factory: string; input?: unknown };

/**
 * Serialized interception rule for a single call target and call number.
 * @public
 */
export type SerializedRule = {
  target: SerializedTarget;
  callNumber: number;
  action: SerializedAction;
};

/**
 * Serialized scenario document persisted by storage adapters.
 * @public
 */
export type SerializedScenario = {
  id: string;
  version: 1;
  createdAt: string;
  rules: SerializedRule[];
};

/**
 * Cache policy configuration for runtime scenario loading.
 * @public
 */
export type RuntimeCacheOptions =
  | { policy: "cache-forever" }
  | { policy: "ttl"; ttlMs: number };

/**
 * Async-local context that carries the active runtime scenario id.
 * @public
 */
export type RuntimeScenarioContext = {
  scenarioId?: string;
};

/**
 * Registered runtime error factories keyed by contract factory name.
 * @public
 */
export type ErrorFactoryRegistry<TContract extends SutContract> = Partial<{
  [TFactoryName in ContractErrorFactoryName<TContract>]: ContractErrorFactory<
    TContract,
    TFactoryName
  >;
}>;

/**
 * Builder API for assigning an action to a single intercepted call.
 * @public
 */
export type ScenarioActionBuilder<
  TContract extends SutContract,
  TReturnValue,
> = {
  returns(value: TReturnValue): ScenarioBuilder<TContract>;
  throwsMessage(message: string): ScenarioBuilder<TContract>;
  throwsFactory<TFactoryName extends ContractErrorFactoryName<TContract>>(
    factory: TFactoryName,
    ...args: ContractErrorFactoryArguments<TContract, TFactoryName>
  ): ScenarioBuilder<TContract>;
};

/**
 * Builder API for configuring rules for a named function.
 * @public
 */
export type ScenarioFunctionRuleBuilder<
  TContract extends SutContract,
  TFunctionName extends ContractFunctionName<TContract>,
> = {
  onCall(
    callNumber: number,
  ): ScenarioActionBuilder<
    TContract,
    ContractFunctionReturnValue<TContract, TFunctionName>
  >;
};

/**
 * Builder API for configuring rules for a named service method.
 * @public
 */
export type ScenarioServiceMethodRuleBuilder<
  TContract extends SutContract,
  TServiceName extends ContractServiceName<TContract>,
  TMethodName extends ContractServiceMethodName<TContract, TServiceName>,
> = {
  onCall(
    callNumber: number,
  ): ScenarioActionBuilder<
    TContract,
    ContractServiceMethodReturnValue<TContract, TServiceName, TMethodName>
  >;
};

/**
 * Builder API for selecting a method on a named service.
 * @public
 */
export type ScenarioServiceRuleBuilder<
  TContract extends SutContract,
  TServiceName extends ContractServiceName<TContract>,
> = {
  method<
    TMethodName extends ContractServiceMethodName<TContract, TServiceName>,
  >(
    method: TMethodName,
  ): ScenarioServiceMethodRuleBuilder<TContract, TServiceName, TMethodName>;
};

/**
 * Scenario builder API used to author and persist interception rules.
 * @public
 */
export type ScenarioBuilder<TContract extends SutContract> = {
  readonly __contract?: TContract;
  readonly id: string;
  service<TServiceName extends ContractServiceName<TContract>>(
    service: TServiceName,
  ): ScenarioServiceRuleBuilder<TContract, TServiceName>;
  fn<TFunctionName extends ContractFunctionName<TContract>>(
    fn: TFunctionName,
  ): ScenarioFunctionRuleBuilder<TContract, TFunctionName>;
  save(): Promise<void>;
  dispose(): Promise<void>;
};

/**
 * Runtime API for wrapping contract functions and services.
 * @public
 */
export type Runtime<TContract extends SutContract> = {
  wrapSyncFunction<TFunctionName extends SyncContractFunctionName<TContract>>(
    name: TFunctionName,
    implementation: ContractFunction<TContract, TFunctionName>,
  ): ContractFunction<TContract, TFunctionName>;
  wrapAsyncFunction<TFunctionName extends AsyncContractFunctionName<TContract>>(
    name: TFunctionName,
    implementation: ContractFunction<TContract, TFunctionName>,
  ): ContractFunction<TContract, TFunctionName>;
  wrapSyncServiceMethod<
    TServiceName extends ContractServiceName<TContract>,
    TMethodName extends SyncContractServiceMethodName<TContract, TServiceName>,
  >(
    ...args: [
      service: TServiceName,
      method: TMethodName,
      implementation: ContractServiceMethod<
        TContract,
        TServiceName,
        TMethodName
      >,
    ]
  ): ContractServiceMethod<TContract, TServiceName, TMethodName>;
  wrapAsyncServiceMethod<
    TServiceName extends ContractServiceName<TContract>,
    TMethodName extends AsyncContractServiceMethodName<TContract, TServiceName>,
  >(
    ...args: [
      service: TServiceName,
      method: TMethodName,
      implementation: ContractServiceMethod<
        TContract,
        TServiceName,
        TMethodName
      >,
    ]
  ): ContractServiceMethod<TContract, TServiceName, TMethodName>;
  wrapSyncService<TServiceName extends SyncContractServiceName<TContract>>(
    service: TServiceName,
    implementation: TContract["services"][TServiceName],
  ): TContract["services"][TServiceName];
  wrapAsyncService<TServiceName extends AsyncContractServiceName<TContract>>(
    service: TServiceName,
    implementation: TContract["services"][TServiceName],
  ): TContract["services"][TServiceName];
};
