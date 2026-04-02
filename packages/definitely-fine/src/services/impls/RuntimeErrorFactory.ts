import { RuntimeConfigurationError } from "../../runtime-errors.js";
import type { IRuntimeErrorFactory } from "../interfaces/IRuntimeErrorFactory.js";
import type {
  ContractErrorFactoryName,
  ErrorFactoryRegistry,
  SutContract,
} from "../../types.js";

function hasRuntimeFactory<TContract extends SutContract>(
  errorFactories: ErrorFactoryRegistry<TContract>,
  factoryName: string,
): factoryName is ContractErrorFactoryName<TContract> {
  return factoryName in errorFactories;
}

/**
 * Default runtime factory-error resolver implementation.
 * @internal
 */
export class RuntimeErrorFactory<
  TContract extends SutContract,
> implements IRuntimeErrorFactory<TContract> {
  private readonly errorFactories: ErrorFactoryRegistry<TContract>;

  constructor(errorFactories: ErrorFactoryRegistry<TContract> | undefined) {
    this.errorFactories = errorFactories ?? {};
  }

  create(
    factoryName: ContractErrorFactoryName<TContract> | string,
    ...input: [input?: unknown]
  ): Error {
    if (!hasRuntimeFactory(this.errorFactories, factoryName)) {
      throw new RuntimeConfigurationError(
        `No runtime error factory registered for "${factoryName}".`,
      );
    }

    const factory = this.errorFactories[factoryName];

    if (typeof factory !== "function") {
      throw new RuntimeConfigurationError(
        `No runtime error factory registered for "${factoryName}".`,
      );
    }

    return Reflect.apply(factory, undefined, input);
  }
}
