export type UnknownFunction = (...args: never[]) => unknown;

export type ServiceContract = Record<string, UnknownFunction>;
export type ServiceContracts = Record<string, ServiceContract>;
export type FunctionContracts = Record<string, UnknownFunction>;
export type ErrorFactoryContracts = Record<string, UnknownFunction>;

export type SutContract = {
  services: ServiceContracts;
  functions: FunctionContracts;
  errors: ErrorFactoryContracts;
};

export type ContractServiceName<TContract extends SutContract> = Extract<
  keyof TContract["services"],
  string
>;

export type ContractFunctionName<TContract extends SutContract> = Extract<
  keyof TContract["functions"],
  string
>;

export type ContractErrorFactoryName<TContract extends SutContract> = Extract<
  keyof TContract["errors"],
  string
>;

export type ContractServiceMethodName<
  TContract extends SutContract,
  TServiceName extends ContractServiceName<TContract>,
> = Extract<keyof TContract["services"][TServiceName], string>;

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

export type ContractErrorFactory<
  TContract extends SutContract,
  TFactoryName extends ContractErrorFactoryName<TContract>,
> = TContract["errors"][TFactoryName];

export type ContractFunctionReturnValue<
  TContract extends SutContract,
  TFunctionName extends ContractFunctionName<TContract>,
> = Awaited<ReturnType<ContractFunction<TContract, TFunctionName>>>;

export type ContractServiceMethodReturnValue<
  TContract extends SutContract,
  TServiceName extends ContractServiceName<TContract>,
  TMethodName extends ContractServiceMethodName<TContract, TServiceName>,
> = Awaited<
  ReturnType<ContractServiceMethod<TContract, TServiceName, TMethodName>>
>;

export type ContractErrorFactoryInput<
  TContract extends SutContract,
  TFactoryName extends ContractErrorFactoryName<TContract>,
> = Parameters<ContractErrorFactory<TContract, TFactoryName>>[0];

type ContractErrorFactoryParameters<
  TContract extends SutContract,
  TFactoryName extends ContractErrorFactoryName<TContract>,
> = Parameters<ContractErrorFactory<TContract, TFactoryName>>;

export type ContractErrorFactoryArguments<
  TContract extends SutContract,
  TFactoryName extends ContractErrorFactoryName<TContract>,
> = ContractErrorFactoryParameters<TContract, TFactoryName>["length"] extends 0
  ? []
  : 0 extends ContractErrorFactoryParameters<TContract, TFactoryName>["length"]
    ? [input?: ContractErrorFactoryInput<TContract, TFactoryName>]
    : [input: ContractErrorFactoryInput<TContract, TFactoryName>];

export type SerializedTarget =
  | { kind: "service-method"; service: string; method: string }
  | { kind: "function"; function: string };

export type SerializedAction =
  | { kind: "return"; value: unknown }
  | { kind: "throw-message"; message: string }
  | { kind: "throw-factory"; factory: string; input?: unknown };

export type SerializedRule = {
  target: SerializedTarget;
  callNumber: number;
  action: SerializedAction;
};

export type SerializedScenario = {
  id: string;
  version: 1;
  createdAt: string;
  rules: SerializedRule[];
};

/**
 * Adapter contract for loading, saving, and deleting persisted scenarios.
 */
export type ScenarioAdapter = {
  saveScenario(scenario: SerializedScenario): Promise<void>;
  loadScenario(scenarioId: string): SerializedScenario | undefined;
  deleteScenario(scenarioId: string): Promise<void>;
  describeScenarioLocation?(scenarioId: string): string;
};

export type RuntimeCacheOptions =
  | { policy: "cache-forever" }
  | { policy: "ttl"; ttlMs: number };

export type RuntimeScenarioContext = {
  scenarioId?: string;
};

export type ErrorFactoryRegistry<TContract extends SutContract> = Partial<{
  [TFactoryName in ContractErrorFactoryName<TContract>]: ContractErrorFactory<
    TContract,
    TFactoryName
  >;
}>;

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
