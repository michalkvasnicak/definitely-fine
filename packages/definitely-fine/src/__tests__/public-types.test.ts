import { assertType, describe, it } from "vitest";

import type { ContractErrorFactoryArguments } from "../index.js";

type DemoContract = {
  services: {
    payments: {
      authorize(input: { amount: number }): Promise<{ ok: true }>;
    };
  };
  functions: {
    generateId(prefix: string): string;
  };
  errors: {
    paymentDeclined(input: { reason: string }): Error;
  };
};

describe("public type exports", () => {
  it("re-exports contract error factory argument tuples", () => {
    assertType<ContractErrorFactoryArguments<DemoContract, "paymentDeclined">>([
      { reason: "blocked" },
    ]);
  });
});
