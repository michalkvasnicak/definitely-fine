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
  /**
   * Named service contracts whose members are callable methods.
   */
  services: ServiceContracts;
  /**
   * Named top-level function contracts.
   */
  functions: FunctionContracts;
  /**
   * Named error factory contracts available to runtime rules.
   */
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
  | {
      /**
       * Marks the target as a service method.
       */
      kind: "service-method";
      /**
       * Service name that owns the intercepted method.
       */
      service: string;
      /**
       * Method name being intercepted on the service.
       */
      method: string;
    }
  | {
      /**
       * Marks the target as a top-level function.
       */
      kind: "function";
      /**
       * Function name being intercepted.
       */
      function: string;
    };

/**
 * Serialized scenario action executed when a rule matches.
 * @public
 */
export type SerializedAction =
  | {
      /**
       * Marks the action as returning a value.
       */
      kind: "return";
      /**
       * Value returned to the caller when the rule matches.
       */
      value: unknown;
    }
  | {
      /**
       * Marks the action as throwing a plain error message.
       */
      kind: "throw-message";
      /**
       * Error message thrown when the rule matches.
       */
      message: string;
    }
  | {
      /**
       * Marks the action as invoking an error factory.
       */
      kind: "throw-factory";
      /**
       * Registered error factory name to invoke.
       */
      factory: string;
      /**
       * Optional input passed to the error factory.
       */
      input?: unknown;
    };

/**
 * Serialized interception rule for a single call target and call number.
 * @public
 */
export type SerializedRule = {
  /**
   * Target that this rule applies to.
   */
  target: SerializedTarget;
  /**
   * One-based call number that activates this rule.
   */
  callNumber: number;
  /**
   * Action executed when the target is called at the matching count.
   */
  action: SerializedAction;
};

/**
 * Serialized scenario document persisted by storage adapters.
 * @public
 */
export type SerializedScenario = {
  /**
   * Stable identifier for the persisted scenario.
   */
  id: string;
  /**
   * Persisted schema version for the scenario document.
   */
  version: 1;
  /**
   * ISO timestamp when the scenario was created.
   */
  createdAt: string;
  /**
   * Ordered list of interception rules stored in the scenario.
   */
  rules: SerializedRule[];
};

/**
 * Cache policy configuration for runtime scenario loading.
 * @public
 */
export type RuntimeCacheOptions =
  | {
      /**
       * Reuses the first loaded scenario until process restart.
       */
      policy: "cache-forever";
    }
  | {
      /**
       * Expires cached scenarios after a time-to-live window.
       */
      policy: "ttl";
      /**
       * Cache lifetime in milliseconds.
       */
      ttlMs: number;
    };

/**
 * Async-local context that carries the active runtime scenario id.
 * @public
 */
export type RuntimeScenarioContext = {
  /**
   * Scenario id currently active in async-local runtime context.
   */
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
  /**
   * Phantom contract marker that preserves generic inference.
   */
  readonly __contract?: TContract;
  /**
   * Scenario id that will be used for persistence and runtime lookup.
   */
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
