import { RuntimeConfigurationError } from "../../runtime-errors.js";
import type { IRuntimeFactoryErrorService } from "../interfaces/IRuntimeFactoryErrorService.js";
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
export class RuntimeFactoryErrorService<
  TContract extends SutContract,
> implements IRuntimeFactoryErrorService<TContract> {
  private readonly errorFactories: ErrorFactoryRegistry<TContract> | undefined;

  constructor(errorFactories: ErrorFactoryRegistry<TContract> | undefined) {
    this.errorFactories = errorFactories;
  }

  createFactoryError(
    factoryName: ContractErrorFactoryName<TContract> | string,
    input: unknown,
  ): Error {
    if (
      !this.errorFactories ||
      !hasRuntimeFactory(this.errorFactories, factoryName)
    ) {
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

    return Reflect.apply(factory, undefined, [input]);
  }
}
