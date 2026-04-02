/**
 * Signals that runtime setup is missing required configuration.
 * @public
 *
 * @example
 * ```ts
 * import { RuntimeConfigurationError } from "definitely-fine";
 *
 * throw new RuntimeConfigurationError("A scenario adapter is required.");
 * ```
 */
export class RuntimeConfigurationError extends Error {
  constructor(message: string, options?: ErrorOptions) {
    super(message, options);
    this.name = "RuntimeConfigurationError";
  }
}
