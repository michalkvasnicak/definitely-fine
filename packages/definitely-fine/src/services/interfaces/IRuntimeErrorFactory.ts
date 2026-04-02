import type { ContractErrorFactoryName, SutContract } from "../../types.js";

/**
 * Internal contract for materializing configured runtime error factories.
 * @internal
 */
export interface IRuntimeErrorFactory<TContract extends SutContract> {
  /**
   * Creates an error from a configured runtime factory.
   */
  create(
    factoryName: ContractErrorFactoryName<TContract> | string,
    ...input: [input?: unknown]
  ): Error;
}
