import type {
  ContractFunctionName,
  ContractServiceName,
  ScenarioFunctionRuleBuilder,
  ScenarioServiceRuleBuilder,
  SutContract,
} from "../../types.js";

/**
 * Internal scenario builder service contract.
 * @internal
 */
export interface IScenarioBuilderService<TContract extends SutContract> {
  /**
   * Phantom contract marker that preserves generic inference.
   */
  readonly __contract?: TContract;
  /**
   * Scenario id used for persistence and runtime lookup.
   */
  readonly id: string;
  /**
   * Starts configuring rules for a named service.
   */
  service<TServiceName extends ContractServiceName<TContract>>(
    service: TServiceName,
  ): ScenarioServiceRuleBuilder<TContract, TServiceName>;
  /**
   * Starts configuring rules for a named top-level function.
   */
  fn<TFunctionName extends ContractFunctionName<TContract>>(
    fn: TFunctionName,
  ): ScenarioFunctionRuleBuilder<TContract, TFunctionName>;
  /**
   * Persists the scenario through the configured storage adapter.
   */
  save(): Promise<void>;
  /**
   * Deletes the persisted scenario through the configured storage adapter.
   */
  dispose(): Promise<void>;
}
