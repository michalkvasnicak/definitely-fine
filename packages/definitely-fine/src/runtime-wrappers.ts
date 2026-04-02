import { type RuntimeScenario } from "./runtime-matcher.js";
import type {
  ServiceContract,
  SerializedTarget,
  UnknownFunction,
} from "./types.js";

type WrappedFunctionOptions = {
  /**
   * Reusable runtime scenario state for the active scenario id.
   */
  resolveRuntimeScenario: () => RuntimeScenario | undefined;
  /**
   * Serialized function or service-method target identifier.
   */
  target: SerializedTarget;
  /**
   * Creates typed errors for `throw-factory` scenario actions.
   */
  createFactoryError: (factoryName: string, input: unknown) => Error;
};

/**
 * Wraps a function only when runtime scenario interception is active.
 * @internal
 */
export function createRuntimeWrappedFunction<
  TFunction extends UnknownFunction,
>(options: {
  /**
   * Original implementation that may be replaced by an intercepted wrapper.
   */
  implementation: TFunction;
  /**
   * Factory that produces the intercepted wrapper for the implementation.
   */
  createWrapper: (
    implementation: TFunction,
    wrappedOptions: WrappedFunctionOptions,
  ) => TFunction;
  /**
   * Serialized identifier for the wrapped target.
   */
  target: SerializedTarget;
  /**
   * Resolves the current runtime scenario from async context and cache.
   */
  resolveRuntimeScenario: () => RuntimeScenario | undefined;
  /**
   * Creates typed errors for `throw-factory` scenario actions.
   */
  createFactoryError: (factoryName: string, input: unknown) => Error;
}): TFunction {
  options.resolveRuntimeScenario();

  return options.createWrapper(options.implementation, {
    resolveRuntimeScenario: options.resolveRuntimeScenario,
    target: options.target,
    createFactoryError: options.createFactoryError,
  });
}

/**
 * Wraps a synchronous function with scenario interception behavior.
 * @internal
 */
export function createWrappedSyncFunction<TFunction extends UnknownFunction>(
  implementation: TFunction,
  options: WrappedFunctionOptions,
): TFunction {
  return new Proxy(implementation, {
    apply(target, thisArg, args) {
      const runtimeScenario = options.resolveRuntimeScenario();

      if (!runtimeScenario) {
        return Reflect.apply(target, thisArg, args);
      }

      const match = runtimeScenario.resolveRuleMatch(options.target);

      if (match?.rule?.action.kind === "return") {
        return match.rule.action.value;
      }

      if (match?.rule?.action.kind === "throw-message") {
        throw new Error(match.rule.action.message);
      }

      if (match?.rule?.action.kind === "throw-factory") {
        throw options.createFactoryError(
          match.rule.action.factory,
          match.rule.action.input,
        );
      }

      return Reflect.apply(target, thisArg, args);
    },
  });
}

/**
 * Wraps an async function with scenario interception behavior.
 * @internal
 */
export function createWrappedAsyncFunction<TFunction extends UnknownFunction>(
  implementation: TFunction,
  options: WrappedFunctionOptions,
): TFunction {
  return new Proxy(implementation, {
    apply(target, thisArg, args) {
      const runtimeScenario = options.resolveRuntimeScenario();

      if (!runtimeScenario) {
        return Reflect.apply(target, thisArg, args);
      }

      const match = runtimeScenario.resolveRuleMatch(options.target);

      if (match?.rule?.action.kind === "return") {
        return Promise.resolve(match.rule.action.value);
      }

      if (match?.rule?.action.kind === "throw-message") {
        return Promise.reject(new Error(match.rule.action.message));
      }

      if (match?.rule?.action.kind === "throw-factory") {
        try {
          return Promise.reject(
            options.createFactoryError(
              match.rule.action.factory,
              match.rule.action.input,
            ),
          );
        } catch (error) {
          return Promise.reject(error);
        }
      }

      return Reflect.apply(target, thisArg, args);
    },
  });
}

/**
 * Wraps each callable method on a service with scenario interception behavior.
 * @internal
 */
export function createWrappedService<
  TService extends ServiceContract,
>(options: {
  /**
   * Service instance whose callable methods may be wrapped.
   */
  implementation: TService;
  /**
   * Factory that wraps each intercepted service method.
   */
  createWrapper: <TFunction extends UnknownFunction>(
    implementation: TFunction,
    wrappedOptions: WrappedFunctionOptions,
  ) => TFunction;
  /**
   * Contract service name represented by the wrapped instance.
   */
  service: string;
  /**
   * Creates typed errors for `throw-factory` scenario actions.
   */
  createFactoryError: (factoryName: string, input: unknown) => Error;
  /**
   * Resolves the current runtime scenario from async context and cache.
   */
  resolveRuntimeScenario: () => RuntimeScenario | undefined;
}): TService {
  const wrappedMethods = new Map<string, UnknownFunction>();

  return new Proxy(options.implementation, {
    get(target, property, _receiver) {
      const value = Reflect.get(target, property, target);

      if (typeof property !== "string" || typeof value !== "function") {
        return value;
      }

      const targetRule: SerializedTarget = {
        kind: "service-method",
        method: property,
        service: options.service,
      };

      const wrappedMethod = wrappedMethods.get(property);

      if (wrappedMethod) {
        return wrappedMethod;
      }

      const nextWrappedMethod = createRuntimeWrappedFunction({
        implementation: value.bind(options.implementation),
        createWrapper: options.createWrapper,
        resolveRuntimeScenario: options.resolveRuntimeScenario,
        target: targetRule,
        createFactoryError: options.createFactoryError,
      });

      wrappedMethods.set(property, nextWrappedMethod);

      return nextWrappedMethod;
    },
  });
}
