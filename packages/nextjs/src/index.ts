import { runWithRuntimeScenarioContext } from "definitely-fine";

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
 * Wraps a Next.js route handler so it runs inside definitely-fine scenario context.
 * @public
 *
 * @example
 * ```ts
 * const handler = withDefinitelyFineScenario(async (request, context) => {
 *   return Response.json({ ok: true, params: context.params });
 * });
 * ```
 */
export function withDefinitelyFineScenario<TContext, TResult>(
  handler: (request: Request, context: TContext) => TResult,
): (request: Request, context: TContext) => TResult {
  return function definitelyFineRouteHandler(
    request: Request,
    context: TContext,
  ): TResult {
    const scenarioId = getScenarioIdFromRequest(request);

    if (scenarioId === undefined) {
      return handler(request, context);
    }

    return runWithRuntimeScenarioContext({ scenarioId }, () => {
      return handler(request, context);
    });
  };
}

/**
 * Wraps a Next.js server action so it runs inside definitely-fine scenario context.
 * @public
 *
 * @example
 * ```ts
 * const submitOrder = withDefinitelyFineServerAction(async (formData: FormData) => {
 *   return { ok: formData.has("orderId") };
 * });
 * ```
 */
export function withDefinitelyFineServerAction<
  TArgs extends unknown[],
  TResult,
>(
  action: (...args: TArgs) => TResult,
): (...args: TArgs) => Promise<Awaited<TResult>> {
  return async function definitelyFineServerAction(
    ...args: TArgs
  ): Promise<Awaited<TResult>> {
    const { headers } = await import("next/headers");
    const requestHeaders = await headers();
    const scenarioId = getScenarioIdFromHeaders(requestHeaders);

    if (scenarioId === undefined) {
      return await action(...args);
    }

    return await runWithRuntimeScenarioContext({ scenarioId }, async () => {
      return await action(...args);
    });
  };
}
