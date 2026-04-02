"use server";

import { withDefinitelyFineServerAction } from "@definitely-fine/nextjs";

import {
  incrementActionCounter,
  type CounterResult,
} from "../lib/demo-runtime";

export const incrementCounterAction = withDefinitelyFineServerAction(
  async function incrementCounterActionImplementation(
    _previousState: CounterResult,
  ): Promise<CounterResult> {
    return incrementActionCounter();
  },
);
