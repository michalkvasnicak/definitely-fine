import type { IRuntimeFactoryErrorService } from "./services/interfaces/IRuntimeFactoryErrorService.js";
import type { IRuntimeScenarioLoaderService } from "./services/interfaces/IRuntimeScenarioLoaderService.js";
import type {
  SutContract,
  ServiceContract,
  SerializedTarget,
  UnknownFunction,
} from "./types.js";

type WrappedFunctionOptions<TContract extends SutContract> = {
  /**
   * Resolves runtime scenario state for the active scenario id.
   */
  runtimeScenarioLoaderService: IRuntimeScenarioLoaderService;
  /**
   * Serialized function or service-method target identifier.
   */
  target: SerializedTarget;
  /**
   * Creates typed errors for `throw-factory` scenario actions.
   */
  factoryErrorService: IRuntimeFactoryErrorService<TContract>;
};

/**
 * Wraps a synchronous function with scenario interception behavior.
 * @internal
 */
export function createWrappedSyncFunction<
  TContract extends SutContract,
  TFunction extends UnknownFunction,
>(
  implementation: TFunction,
  options: WrappedFunctionOptions<TContract>,
): TFunction {
  return new Proxy(implementation, {
    apply(target, thisArg, args) {
      const runtimeScenario = options.runtimeScenarioLoaderService.resolve();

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
        throw options.factoryErrorService.createFactoryError(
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
export function createWrappedAsyncFunction<
  TContract extends SutContract,
  TFunction extends UnknownFunction,
>(
  implementation: TFunction,
  options: WrappedFunctionOptions<TContract>,
): TFunction {
  return new Proxy(implementation, {
    apply(target, thisArg, args) {
      const runtimeScenario = options.runtimeScenarioLoaderService.resolve();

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
            options.factoryErrorService.createFactoryError(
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
  TContract extends SutContract,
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
    wrappedOptions: WrappedFunctionOptions<TContract>,
  ) => TFunction;
  /**
   * Contract service name represented by the wrapped instance.
   */
  service: string;
  /**
   * Creates typed errors for `throw-factory` scenario actions.
   */
  factoryErrorService: IRuntimeFactoryErrorService<TContract>;
  /**
   * Resolves the current runtime scenario from async context and cache.
   */
  runtimeScenarioLoaderService: IRuntimeScenarioLoaderService;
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

      const nextWrappedMethod = options.createWrapper(
        value.bind(options.implementation),
        {
          runtimeScenarioLoaderService: options.runtimeScenarioLoaderService,
          target: targetRule,
          factoryErrorService: options.factoryErrorService,
        },
      );

      wrappedMethods.set(property, nextWrappedMethod);

      return nextWrappedMethod;
    },
  });
}
