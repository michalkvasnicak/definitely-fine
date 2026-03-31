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
  counterScope: RuntimeTargetCounterScope;
  scenarioId: string;
  target: SerializedTarget;
  loadRuntimeScenario: () => SerializedScenario | undefined;
  createFactoryError: (factoryName: string, input: unknown) => Error;
};

export function createRuntimeWrappedFunction<
  TFunction extends UnknownFunction,
>(options: {
  implementation: TFunction;
  createWrapper: (
    implementation: TFunction,
    wrappedOptions: WrappedFunctionOptions,
  ) => TFunction;
  counterScope: RuntimeTargetCounterScope;
  scenarioId: string;
  target: SerializedTarget;
  createFactoryError: (factoryName: string, input: unknown) => Error;
  loadRuntimeScenario: (() => SerializedScenario | undefined) | undefined;
}): TFunction {
  const scenario = options.loadRuntimeScenario?.();

  if (
    !scenario ||
    !options.loadRuntimeScenario ||
    !hasScenarioRuleForTarget(scenario, options.target)
  ) {
    return options.implementation;
  }

  return options.createWrapper(options.implementation, {
    counterScope: options.counterScope,
    scenarioId: options.scenarioId,
    target: options.target,
    createFactoryError: options.createFactoryError,
    loadRuntimeScenario: options.loadRuntimeScenario,
  });
}

export function createWrappedSyncFunction<TFunction extends UnknownFunction>(
  implementation: TFunction,
  options: WrappedFunctionOptions,
): TFunction {
  return new Proxy(implementation, {
    apply(target, thisArg, args) {
      const scenario = options.loadRuntimeScenario();

      if (scenario && hasScenarioRuleForTarget(scenario, options.target)) {
        const match = resolveRuntimeRuleMatch({
          counterScope: options.counterScope,
          scenarioId: options.scenarioId,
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

export function createWrappedAsyncFunction<TFunction extends UnknownFunction>(
  implementation: TFunction,
  options: WrappedFunctionOptions,
): TFunction {
  return new Proxy(implementation, {
    apply(target, thisArg, args) {
      const scenario = options.loadRuntimeScenario();

      if (scenario && hasScenarioRuleForTarget(scenario, options.target)) {
        const match = resolveRuntimeRuleMatch({
          counterScope: options.counterScope,
          scenarioId: options.scenarioId,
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

export function createWrappedService<
  TService extends ServiceContract,
>(options: {
  implementation: TService;
  createWrapper: <TFunction extends UnknownFunction>(
    implementation: TFunction,
    wrappedOptions: WrappedFunctionOptions,
  ) => TFunction;
  counterScope: RuntimeTargetCounterScope;
  scenarioId: string;
  service: string;
  createFactoryError: (factoryName: string, input: unknown) => Error;
  loadRuntimeScenario: (() => SerializedScenario | undefined) | undefined;
}): TService {
  const loadRuntimeScenario = options.loadRuntimeScenario;
  const scenario = loadRuntimeScenario?.();

  if (!scenario || !loadRuntimeScenario) {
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

      if (!hasScenarioRuleForTarget(loadRuntimeScenario(), targetRule)) {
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
        scenarioId: options.scenarioId,
        target: targetRule,
        createFactoryError: options.createFactoryError,
        loadRuntimeScenario,
      });

      wrappedMethods.set(property, nextWrappedMethod);

      return nextWrappedMethod;
    },
  });
}
