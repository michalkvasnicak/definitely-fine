import { runWithRuntimeScenarioContext } from "definitely-fine";

import type {
  Context,
  Env,
  Handler,
  Input,
  MiddlewareHandler,
  Next,
} from "hono";
import type { HandlerResponse } from "hono/types";

/**
 * Header name used to carry the active definitely-fine scenario id.
 * @public
 */
export const DEFINITELY_FINE_SCENARIO_HEADER = "x-definitely-fine-scenario-id";

/**
 * Returns the raw definitely-fine scenario header value from a `Headers` object.
 * @public
 *
 * @example
 * ```ts
 * const scenarioId = getScenarioIdFromHeaders(
 *   new Headers([[DEFINITELY_FINE_SCENARIO_HEADER, "checkout"]]),
 * );
 * ```
 */
export function getScenarioIdFromHeaders(headers: Headers): string | undefined {
  return headers.get(DEFINITELY_FINE_SCENARIO_HEADER) ?? undefined;
}

/**
 * Returns the raw definitely-fine scenario header value from a `Request`.
 * @public
 *
 * @example
 * ```ts
 * const scenarioId = getScenarioIdFromRequest(
 *   new Request("https://example.test", {
 *     headers: {
 *       [DEFINITELY_FINE_SCENARIO_HEADER]: "checkout",
 *     },
 *   }),
 * );
 * ```
 */
export function getScenarioIdFromRequest(request: Request): string | undefined {
  return getScenarioIdFromHeaders(request.headers);
}

/**
 * Returns the raw definitely-fine scenario header value from a Hono `Context`.
 * @public
 *
 * @example
 * ```ts
 * app.get("/demo", (context) => {
 *   return context.text(getScenarioIdFromContext(context) ?? "none");
 * });
 * ```
 */
export function getScenarioIdFromContext<
  TEnv extends Env,
  TPath extends string,
  TInput extends Input,
>(context: Context<TEnv, TPath, TInput>): string | undefined {
  return getScenarioIdFromRequest(context.req.raw);
}

/**
 * Wraps a Hono handler or middleware so it runs inside definitely-fine scenario context.
 * @public
 *
 * @example
 * ```ts
 * const handler = withDefinitelyFineScenario((context) => {
 *   return context.json({ ok: true });
 * });
 * ```
 */
export function withDefinitelyFineScenario<
  TEnv extends Env,
  TPath extends string,
  TInput extends Input,
  TResult extends HandlerResponse<unknown>,
>(
  handler: Handler<TEnv, TPath, TInput, TResult>,
): Handler<TEnv, TPath, TInput, TResult>;
export function withDefinitelyFineScenario<
  TEnv extends Env,
  TPath extends string,
  TInput extends Input,
  TResult extends HandlerResponse<unknown>,
>(
  handler: MiddlewareHandler<TEnv, TPath, TInput, TResult>,
): MiddlewareHandler<TEnv, TPath, TInput, TResult>;
export function withDefinitelyFineScenario<
  TEnv extends Env,
  TPath extends string,
  TInput extends Input,
  TResult extends HandlerResponse<unknown>,
>(
  handler:
    | Handler<TEnv, TPath, TInput, TResult>
    | MiddlewareHandler<TEnv, TPath, TInput, TResult>,
) {
  return function definitelyFineHonoHandler(
    context: Context<TEnv, TPath, TInput>,
    next: Next,
  ): TResult | Promise<TResult | void> {
    const scenarioId = getScenarioIdFromContext(context);

    if (scenarioId === undefined) {
      return handler(context, next);
    }

    return runWithRuntimeScenarioContext({ scenarioId }, () => {
      return handler(context, next);
    });
  };
}

/**
 * Creates Hono middleware that activates definitely-fine scenario context for downstream handlers.
 * @public
 *
 * @example
 * ```ts
 * const app = new Hono();
 *
 * app.use("*", definitelyFineScenarioMiddleware());
 * ```
 */
export function definitelyFineScenarioMiddleware<
  TEnv extends Env,
  TPath extends string = string,
  TInput extends Input = Input,
>(): MiddlewareHandler<TEnv, TPath, TInput> {
  return withDefinitelyFineScenario(async (_context, next) => {
    await next();
  });
}
