import { beforeEach, describe, expect, it } from "vitest";

import {
  createRuntimeTargetCounterScope,
  resetRuntimeTargetCounters,
  resolveRuntimeRuleMatch,
} from "../runtime-matcher.js";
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
  beforeEach(() => {
    resetRuntimeTargetCounters();
  });

  it("increments counters per target and resolves the configured nth function call", () => {
    const counterScope = createRuntimeTargetCounterScope();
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

    expect(
      resolveRuntimeRuleMatch({
        counterScope,
        scenarioId: "scenario-1",
        scenario,
        target: { kind: "function", function: "generateId" },
      }),
    ).toEqual({ callNumber: 1, rule: undefined });
    expect(
      resolveRuntimeRuleMatch({
        counterScope,
        scenarioId: "scenario-1",
        scenario,
        target: {
          kind: "function",
          function: "formatId",
        },
      }),
    ).toEqual({ callNumber: 1, rule: firstOtherRule });
    expect(
      resolveRuntimeRuleMatch({
        counterScope,
        scenarioId: "scenario-1",
        scenario,
        target: {
          kind: "function",
          function: "generateId",
        },
      }),
    ).toEqual({ callNumber: 2, rule: secondGenerateIdRule });
    expect(
      resolveRuntimeRuleMatch({
        counterScope,
        scenarioId: "scenario-1",
        scenario,
        target: {
          kind: "function",
          function: "generateId",
        },
      }),
    ).toEqual({ callNumber: 3, rule: undefined });
  });

  it("keeps counters isolated by scenario id", () => {
    const counterScope = createRuntimeTargetCounterScope();
    const firstRule: SerializedRule = {
      target: { kind: "function", function: "generateId" },
      callNumber: 1,
      action: { kind: "return", value: "generated-1" },
    };
    const scenario = createSerializedScenario([firstRule]);

    expect(
      resolveRuntimeRuleMatch({
        counterScope,
        scenarioId: "scenario-a",
        scenario,
        target: {
          kind: "function",
          function: "generateId",
        },
      }),
    ).toEqual({ callNumber: 1, rule: firstRule });
    expect(
      resolveRuntimeRuleMatch({
        counterScope,
        scenarioId: "scenario-a",
        scenario,
        target: {
          kind: "function",
          function: "generateId",
        },
      }),
    ).toEqual({ callNumber: 2, rule: undefined });
    expect(
      resolveRuntimeRuleMatch({
        counterScope,
        scenarioId: "scenario-b",
        scenario,
        target: {
          kind: "function",
          function: "generateId",
        },
      }),
    ).toEqual({ callNumber: 1, rule: firstRule });
  });

  it("keeps counters isolated by runtime counter scope", () => {
    const firstScope = createRuntimeTargetCounterScope();
    const secondScope = createRuntimeTargetCounterScope();
    const secondCallRule: SerializedRule = {
      target: { kind: "function", function: "generateId" },
      callNumber: 2,
      action: { kind: "return", value: "generated-2" },
    };
    const scenario = createSerializedScenario([secondCallRule]);

    expect(
      resolveRuntimeRuleMatch({
        counterScope: firstScope,
        scenarioId: "scenario-1",
        scenario,
        target: {
          kind: "function",
          function: "generateId",
        },
      }),
    ).toEqual({ callNumber: 1, rule: undefined });
    expect(
      resolveRuntimeRuleMatch({
        counterScope: secondScope,
        scenarioId: "scenario-1",
        scenario,
        target: {
          kind: "function",
          function: "generateId",
        },
      }),
    ).toEqual({ callNumber: 1, rule: undefined });
  });
});
