import { describe, expect, it } from "vitest";

import { RuntimeScenario } from "../runtime-matcher.js";
import type { SerializedRule, SerializedScenario } from "../types.js";

function createSerializedScenario(rules: SerializedRule[]): SerializedScenario {
  return {
    id: "scenario-1",
    version: 1,
    createdAt: new Date().toISOString(),
    rules,
  };
}

describe("runtime matcher", () => {
  it("increments counters per target and resolves the configured nth function call", () => {
    const runtimeScenario = new RuntimeScenario("scenario-1", undefined);
    const secondGenerateIdRule: SerializedRule = {
      target: { kind: "function", function: "generateId" },
      callNumber: 2,
      action: { kind: "return", value: "generated-2" },
    };
    const firstOtherRule: SerializedRule = {
      target: { kind: "function", function: "formatId" },
      callNumber: 1,
      action: { kind: "throw-message", message: "stop" },
    };
    const scenario = createSerializedScenario([
      secondGenerateIdRule,
      firstOtherRule,
    ]);
    runtimeScenario.setSerializedScenario(scenario);

    expect(
      runtimeScenario.resolveRuleMatch({
        kind: "function",
        function: "generateId",
      }),
    ).toEqual({ callNumber: 1, rule: undefined });
    expect(
      runtimeScenario.resolveRuleMatch({
        kind: "function",
        function: "formatId",
      }),
    ).toEqual({ callNumber: 1, rule: firstOtherRule });
    expect(
      runtimeScenario.resolveRuleMatch({
        kind: "function",
        function: "generateId",
      }),
    ).toEqual({ callNumber: 2, rule: secondGenerateIdRule });
    expect(
      runtimeScenario.resolveRuleMatch({
        kind: "function",
        function: "generateId",
      }),
    ).toEqual({ callNumber: 3, rule: undefined });
  });

  it("keeps counters isolated by runtime scenario state", () => {
    const firstScenario = new RuntimeScenario("scenario-a", undefined);
    const secondScenario = new RuntimeScenario("scenario-b", undefined);
    const firstRule: SerializedRule = {
      target: { kind: "function", function: "generateId" },
      callNumber: 1,
      action: { kind: "return", value: "generated-1" },
    };
    const scenario = createSerializedScenario([firstRule]);
    firstScenario.setSerializedScenario(scenario);
    secondScenario.setSerializedScenario(scenario);

    expect(
      firstScenario.resolveRuleMatch({
        kind: "function",
        function: "generateId",
      }),
    ).toEqual({ callNumber: 1, rule: firstRule });
    expect(
      firstScenario.resolveRuleMatch({
        kind: "function",
        function: "generateId",
      }),
    ).toEqual({ callNumber: 2, rule: undefined });
    expect(
      secondScenario.resolveRuleMatch({
        kind: "function",
        function: "generateId",
      }),
    ).toEqual({ callNumber: 1, rule: firstRule });
  });

  it("falls through when the active scenario has no matching target rule", () => {
    const runtimeScenario = new RuntimeScenario("scenario-1", undefined);
    const secondCallRule: SerializedRule = {
      target: { kind: "function", function: "generateId" },
      callNumber: 2,
      action: { kind: "return", value: "generated-2" },
    };
    const scenario = createSerializedScenario([secondCallRule]);
    runtimeScenario.setSerializedScenario(scenario);

    expect(
      runtimeScenario.resolveRuleMatch({
        kind: "function",
        function: "formatId",
      }),
    ).toBeUndefined();
  });
});
