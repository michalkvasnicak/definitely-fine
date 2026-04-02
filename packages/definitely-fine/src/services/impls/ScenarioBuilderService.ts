import { randomUUID } from "node:crypto";

import type { IScenarioBuilderService } from "../interfaces/IScenarioBuilderService.js";
import type { IScenarioStorageAdapter } from "../interfaces/IScenarioStorageAdapter.js";
import type {
  ContractErrorFactoryArguments,
  ContractErrorFactoryName,
  ContractFunctionName,
  ContractFunctionReturnValue,
  ContractServiceMethodName,
  ContractServiceMethodReturnValue,
  ContractServiceName,
  ScenarioActionBuilder,
  ScenarioBuilder,
  ScenarioFunctionRuleBuilder,
  ScenarioServiceMethodRuleBuilder,
  ScenarioServiceRuleBuilder,
  SerializedRule,
  SerializedTarget,
  SutContract,
} from "../../types.js";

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
 * Default scenario builder implementation.
 * @internal
 */
export class ScenarioBuilderService<
  TContract extends SutContract,
> implements IScenarioBuilderService<TContract> {
  declare readonly __contract?: TContract;

  readonly id: string;

  private readonly adapter: IScenarioStorageAdapter;

  private readonly createdAt: string;

  private readonly context: ScenarioBuilderContext<TContract>;

  constructor(adapter: IScenarioStorageAdapter) {
    this.adapter = adapter;
    this.id = randomUUID();
    this.createdAt = new Date().toISOString();
    this.context = {
      rules: [],
      scenario: this,
    };
  }

  service<TServiceName extends ContractServiceName<TContract>>(
    service: TServiceName,
  ): ScenarioServiceRuleBuilder<TContract, TServiceName> {
    return createScenarioServiceRuleBuilder(this.context, service);
  }

  fn<TFunctionName extends ContractFunctionName<TContract>>(
    fn: TFunctionName,
  ): ScenarioFunctionRuleBuilder<TContract, TFunctionName> {
    return createScenarioFunctionRuleBuilder(this.context, fn);
  }

  async save(): Promise<void> {
    await this.adapter.saveScenario({
      id: this.id,
      version: 1,
      createdAt: this.createdAt,
      rules: this.context.rules,
    });
  }

  async dispose(): Promise<void> {
    await this.adapter.deleteScenario(this.id);
  }
}
