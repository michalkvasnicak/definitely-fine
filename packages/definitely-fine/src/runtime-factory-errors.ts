import { RuntimeConfigurationError } from "./runtime-errors.js";
import type {
  ContractErrorFactoryName,
  ErrorFactoryRegistry,
  SutContract,
} from "./types.js";

function hasRuntimeFactory<TContract extends SutContract>(
  errorFactories: ErrorFactoryRegistry<TContract>,
  factoryName: string,
): factoryName is ContractErrorFactoryName<TContract> {
  return factoryName in errorFactories;
}

/**
 * Creates the internal resolver used to materialize configured error factories.
 * @internal
 */
export function createFactoryErrorResolver<TContract extends SutContract>(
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
