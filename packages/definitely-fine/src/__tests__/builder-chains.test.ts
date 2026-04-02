import { mkdtemp, readFile, rm } from "node:fs/promises";
import { join } from "node:path";
import { tmpdir } from "node:os";

import { assertType, describe, expect, it } from "vitest";

import {
  createScenario,
  type ScenarioBuilder,
  type SerializedScenario,
} from "../index.js";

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
    maybeFailure(input?: { reason: string }): Error;
    unexpectedFailure(): Error;
  };
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

function isSerializedScenario(value: unknown): value is SerializedScenario {
  return (
    isRecord(value) &&
    typeof value.id === "string" &&
    value.version === 1 &&
    typeof value.createdAt === "string" &&
    Array.isArray(value.rules)
  );
}

async function readPersistedScenario(
  directory: string,
  scenarioId: string,
): Promise<SerializedScenario> {
  const parsedValue: unknown = JSON.parse(
    await readFile(join(directory, `${scenarioId}.json`), "utf8"),
  );

  if (!isSerializedScenario(parsedValue)) {
    throw new Error("expected persisted scenario JSON");
  }

  return parsedValue;
}

describe("builder chains", () => {
  it("records chained function and service-method rules", async () => {
    const directory = await mkdtemp(join(tmpdir(), "definitely-fine-builder-"));

    try {
      const scenario = createScenario<DemoContract>({ directory });
      const chainedScenario = scenario
        .service("payments")
        .method("authorize")
        .onCall(2)
        .returns({ ok: true })
        .fn("generateId")
        .onCall(3)
        .throwsFactory("paymentDeclined", { reason: "blocked" });

      expect(chainedScenario).toBe(scenario);

      await scenario.save();

      const savedScenario = await readPersistedScenario(directory, scenario.id);

      expect(savedScenario.rules).toEqual([
        {
          target: {
            kind: "service-method",
            service: "payments",
            method: "authorize",
          },
          callNumber: 2,
          action: { kind: "return", value: { ok: true } },
        },
        {
          target: { kind: "function", function: "generateId" },
          callNumber: 3,
          action: {
            kind: "throw-factory",
            factory: "paymentDeclined",
            input: { reason: "blocked" },
          },
        },
      ]);
    } finally {
      await rm(directory, { force: true, recursive: true });
    }
  });

  it("typechecks builder chains against contract return values and factory inputs", () => {
    const scenario = createScenario<DemoContract>({
      directory: ".tmp/scenarios",
    });

    assertType<ScenarioBuilder<DemoContract>>(
      scenario.fn("generateId").onCall(1).returns("generated-1"),
    );
    assertType<ScenarioBuilder<DemoContract>>(
      scenario
        .service("payments")
        .method("authorize")
        .onCall(2)
        .returns({ ok: true }),
    );
    assertType<ScenarioBuilder<DemoContract>>(
      scenario.fn("generateId").onCall(3).throwsFactory("unexpectedFailure"),
    );
    assertType<ScenarioBuilder<DemoContract>>(
      scenario.fn("generateId").onCall(4).throwsFactory("maybeFailure"),
    );
    assertType<ScenarioBuilder<DemoContract>>(
      scenario
        .fn("generateId")
        .onCall(5)
        .throwsFactory("maybeFailure", { reason: "optional" }),
    );

    // @ts-expect-error: paymentDeclined requires an input payload.
    scenario.fn("generateId").onCall(6).throwsFactory("paymentDeclined");
  });

  it("rejects duplicate function rules with the same call number immediately", () => {
    const scenario = createScenario<DemoContract>({
      directory: ".tmp/scenarios",
    });

    scenario.fn("generateId").onCall(1).returns("first");

    expect(() => {
      scenario.fn("generateId").onCall(1).throwsMessage("duplicate");
    }).toThrowError(
      "Duplicate scenario rule for function generateId on call 1.",
    );
  });

  it("rejects duplicate service-method rules with the same call number immediately", () => {
    const scenario = createScenario<DemoContract>({
      directory: ".tmp/scenarios",
    });

    scenario
      .service("payments")
      .method("authorize")
      .onCall(2)
      .returns({ ok: true });

    expect(() => {
      scenario
        .service("payments")
        .method("authorize")
        .onCall(2)
        .throwsMessage("duplicate");
    }).toThrowError(
      "Duplicate scenario rule for service method payments.authorize on call 2.",
    );
  });
});
