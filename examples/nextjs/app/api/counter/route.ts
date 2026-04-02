import { withDefinitelyFineScenario } from "@definitely-fine/nextjs";

import { incrementApiCounter } from "../../../lib/demo-runtime";

export const runtime = "nodejs";

async function postCounterResponse(_request: Request): Promise<Response> {
  return Response.json(incrementApiCounter());
}

export const POST = withDefinitelyFineScenario(postCounterResponse);
