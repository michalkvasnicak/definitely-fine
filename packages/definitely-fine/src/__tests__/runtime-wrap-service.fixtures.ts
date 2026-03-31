type DemoContract = {
  services: {
    math: {
      double(input: { value: number }): number;
      triple(input: { value: number }): number;
    };
    payments: {
      authorize(input: { amount: number }): Promise<{ ok: true }>;
      refund(input: { id: string }): Promise<{ refunded: true }>;
    };
  };
  functions: {
    generateId(prefix: string): string;
  };
  errors: {
    paymentDeclined(input: { reason: string }): Error;
  };
};

class PaymentDeclinedError extends Error {
  readonly reason: string;

  constructor(reason: string) {
    super(`payment declined: ${reason}`);
    this.name = "PaymentDeclinedError";
    this.reason = reason;
  }
}

const demoErrorFactories = {
  paymentDeclined(input: { reason: string }): Error {
    return new PaymentDeclinedError(input.reason);
  },
};

export { demoErrorFactories, PaymentDeclinedError };
export type { DemoContract };
