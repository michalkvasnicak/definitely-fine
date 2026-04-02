import {
  hasScenarioRuleForTarget,
  resolveRuntimeRuleMatch,
  type RuntimeTargetCounterScope,
} from "./runtime-matcher.js";
import type {
  ServiceContract,
  SerializedScenario,
  SerializedTarget,
  UnknownFunction,
} from "./types.js";

type WrappedFunctionOptions = {
  /**
   * Counter scope used to track call numbers for the wrapped target.
   */
  counterScope: RuntimeTargetCounterScope;
  /**
   * Serialized function or service-method target identifier.
   */
  target: SerializedTarget;
  /**
   * Reads the currently active scenario id from runtime context.
   */
  resolveScenarioId: () => string | undefined;
  /**
   * Loads the persisted scenario for the active scenario id.
   */
  loadRuntimeScenario: (
    scenarioId: string | undefined,
  ) => SerializedScenario | undefined;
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
   * Counter scope used to track call order.
   */
  counterScope: RuntimeTargetCounterScope;
  /**
   * Serialized identifier for the wrapped target.
   */
  target: SerializedTarget;
  /**
   * Indicates whether the runtime is pinned to one scenario id.
   */
  hasStaticScenarioId: boolean;
  /**
   * Reads the current runtime scenario id.
   */
  resolveScenarioId: () => string | undefined;
  /**
   * Creates typed errors for `throw-factory` scenario actions.
   */
  createFactoryError: (factoryName: string, input: unknown) => Error;
  /**
   * Loads the persisted scenario for the active id when interception is enabled.
   */
  loadRuntimeScenario:
    | ((scenarioId: string | undefined) => SerializedScenario | undefined)
    | undefined;
}): TFunction {
  const scenarioId = options.resolveScenarioId();
  const scenario = options.loadRuntimeScenario?.(scenarioId);

  if (!options.loadRuntimeScenario) {
    return options.implementation;
  }

  if (
    options.hasStaticScenarioId &&
    (!scenario || !hasScenarioRuleForTarget(scenario, options.target))
  ) {
    return options.implementation;
  }

  return options.createWrapper(options.implementation, {
    counterScope: options.counterScope,
    target: options.target,
    resolveScenarioId: options.resolveScenarioId,
    createFactoryError: options.createFactoryError,
    loadRuntimeScenario: options.loadRuntimeScenario,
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
      const scenarioId = options.resolveScenarioId();

      if (!scenarioId) {
        return Reflect.apply(target, thisArg, args);
      }

      const scenario = options.loadRuntimeScenario(scenarioId);

      if (scenario && hasScenarioRuleForTarget(scenario, options.target)) {
        const match = resolveRuntimeRuleMatch({
          counterScope: options.counterScope,
          scenarioId,
          scenario,
          target: options.target,
        });

        if (match.rule?.action.kind === "return") {
          return match.rule.action.value;
        }

        if (match.rule?.action.kind === "throw-message") {
          throw new Error(match.rule.action.message);
        }

        if (match.rule?.action.kind === "throw-factory") {
          throw options.createFactoryError(
            match.rule.action.factory,
            match.rule.action.input,
          );
        }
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
      const scenarioId = options.resolveScenarioId();

      if (!scenarioId) {
        return Reflect.apply(target, thisArg, args);
      }

      const scenario = options.loadRuntimeScenario(scenarioId);

      if (scenario && hasScenarioRuleForTarget(scenario, options.target)) {
        const match = resolveRuntimeRuleMatch({
          counterScope: options.counterScope,
          scenarioId,
          scenario,
          target: options.target,
        });

        if (match.rule?.action.kind === "return") {
          return Promise.resolve(match.rule.action.value);
        }

        if (match.rule?.action.kind === "throw-message") {
          return Promise.reject(new Error(match.rule.action.message));
        }

        if (match.rule?.action.kind === "throw-factory") {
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
   * Counter scope used to track per-method call numbers.
   */
  counterScope: RuntimeTargetCounterScope;
  /**
   * Contract service name represented by the wrapped instance.
   */
  service: string;
  /**
   * Indicates whether the runtime is pinned to one scenario id.
   */
  hasStaticScenarioId: boolean;
  /**
   * Reads the current runtime scenario id.
   */
  resolveScenarioId: () => string | undefined;
  /**
   * Creates typed errors for `throw-factory` scenario actions.
   */
  createFactoryError: (factoryName: string, input: unknown) => Error;
  /**
   * Loads the persisted scenario for the active id when interception is enabled.
   */
  loadRuntimeScenario:
    | ((scenarioId: string | undefined) => SerializedScenario | undefined)
    | undefined;
}): TService {
  const loadRuntimeScenario = options.loadRuntimeScenario;
  const scenario = loadRuntimeScenario?.(options.resolveScenarioId());

  if (!loadRuntimeScenario || (options.hasStaticScenarioId && !scenario)) {
    return options.implementation;
  }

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

      if (
        options.hasStaticScenarioId &&
        !hasScenarioRuleForTarget(
          loadRuntimeScenario(options.resolveScenarioId()),
          targetRule,
        )
      ) {
        return value;
      }

      const wrappedMethod = wrappedMethods.get(property);

      if (wrappedMethod) {
        return wrappedMethod;
      }

      const nextWrappedMethod = createRuntimeWrappedFunction({
        implementation: value.bind(options.implementation),
        createWrapper: options.createWrapper,
        counterScope: options.counterScope,
        hasStaticScenarioId: options.hasStaticScenarioId,
        resolveScenarioId: options.resolveScenarioId,
        target: targetRule,
        createFactoryError: options.createFactoryError,
        loadRuntimeScenario,
      });

      wrappedMethods.set(property, nextWrappedMethod);

      return nextWrappedMethod;
    },
  });
}
