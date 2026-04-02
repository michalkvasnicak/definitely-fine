import type { ContractErrorFactoryName, SutContract } from "../../types.js";

/**
 * Internal contract for materializing configured runtime error factories.
 * @internal
 */
export interface IRuntimeFactoryErrorService<TContract extends SutContract> {
  /**
   * Creates an error from a configured runtime factory.
   */
  createFactoryError(
    factoryName: ContractErrorFactoryName<TContract> | string,
    input: unknown,
  ): Error;
}
