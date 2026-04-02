import { mkdtemp, readFile, readdir, rm, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { tmpdir } from "node:os";

import { describe, expect, it } from "vitest";

import {
  createRuntime,
  createScenario,
  runWithRuntimeScenarioContext,
  type SerializedScenario,
} from "../index.js";

type DemoContract = {
  services: {
    math: {
      double(input: { value: number }): number;
    };
    payments: {
      authorize(input: { amount: number }): Promise<{ ok: true }>;
    };
  };
  functions: {
    generateId(prefix: string): string;
    fetchId(prefix: string): Promise<string>;
  };
  errors: {
    paymentDeclined(input: { reason: string }): Error;
  };
};

class MathService {
  #multiplier = 2;

  double(input: { value: number }): number {
    return input.value * this.#multiplier;
  }
}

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

function parseSerializedScenario(jsonText: string): SerializedScenario {
  const parsedValue: unknown = JSON.parse(jsonText);

  if (!isSerializedScenario(parsedValue)) {
    throw new Error("expected persisted scenario JSON");
  }

  return parsedValue;
}

async function writePersistedScenario(
  directory: string,
  scenarioId: string,
): Promise<void> {
  const persistedScenario: SerializedScenario = {
    id: scenarioId,
    version: 1,
    createdAt: new Date().toISOString(),
    rules: [
      {
        target: { kind: "function", function: "generateId" },
        callNumber: 1,
        action: { kind: "return", value: "generated-1" },
      },
    ],
  };

  await writeFile(
    join(directory, `${scenarioId}.json`),
    JSON.stringify(persistedScenario),
  );
}

describe("scenario persistence", () => {
  it("skips persisted-scenario loading entirely when the runtime is disabled", async () => {
    const directory = await mkdtemp(
      join(tmpdir(), "definitely-fine-scenario-"),
    );

    try {
      await writeFile(join(directory, "scenario-disabled.json"), "{not json");

      const runtime = createRuntime<DemoContract>({
        enabled: false,
        directory,
      });
      const generateId = (prefix: string) => `${prefix}-disabled`;
      const payments = {
        authorize: async (_input: {
          amount: number;
        }): Promise<{ ok: true }> => ({ ok: true }),
      };

      expect(runtime.wrapSyncFunction("generateId", generateId)).toBe(
        generateId,
      );
      expect(
        runtime.wrapAsyncServiceMethod(
          "payments",
          "authorize",
          payments.authorize,
        ),
      ).toBe(payments.authorize);
      expect(runtime.wrapAsyncService("payments", payments)).toBe(payments);
    } finally {
      await rm(directory, { force: true, recursive: true });
    }
  });

  it("reuses the loaded scenario while it remains cached", async () => {
    const directory = await mkdtemp(
      join(tmpdir(), "definitely-fine-scenario-"),
    );

    try {
      const scenario = createScenario<DemoContract>({ directory });

      scenario.fn("generateId").onCall(1).returns("generated-1");
      await scenario.save();

      const runtime = createRuntime<DemoContract>({
        directory,
      });
      const generateId = (prefix: string) => `${prefix}-cached`;

      const wrappedGenerateId = runtime.wrapSyncFunction(
        "generateId",
        generateId,
      );

      expect(
        runWithRuntimeScenarioContext({ scenarioId: scenario.id }, () => {
          return wrappedGenerateId("cache");
        }),
      ).toBe("generated-1");

      await writeFile(join(directory, `${scenario.id}.json`), "{not json");

      expect(wrappedGenerateId).not.toBe(generateId);
      expect(
        runWithRuntimeScenarioContext({ scenarioId: scenario.id }, () => {
          return wrappedGenerateId("cache");
        }),
      ).toBe("cache-cached");
    } finally {
      await rm(directory, { force: true, recursive: true });
    }
  });

  it("reloads a scenario after its cache entry is evicted", async () => {
    const directory = await mkdtemp(
      join(tmpdir(), "definitely-fine-scenario-"),
    );

    try {
      const scenario = createScenario<DemoContract>({ directory });

      scenario.fn("generateId").onCall(1).returns("generated-1");
      await scenario.save();

      const runtime = createRuntime<DemoContract>({
        directory,
        cache: { ttlMs: 1 },
      });
      const generateId = (prefix: string) => `${prefix}-ttl`;
      const wrappedGenerateId = runtime.wrapSyncFunction(
        "generateId",
        generateId,
      );

      expect(
        runWithRuntimeScenarioContext({ scenarioId: scenario.id }, () => {
          return wrappedGenerateId("cache");
        }),
      ).toBe("generated-1");

      await writeFile(join(directory, `${scenario.id}.json`), "{not json");
      await new Promise((resolve) => setTimeout(resolve, 5));

      expect(() =>
        runWithRuntimeScenarioContext({ scenarioId: scenario.id }, () => {
          wrappedGenerateId("cache");
        }),
      ).toThrowError(/persisted scenario data/i);
    } finally {
      await rm(directory, { force: true, recursive: true });
    }
  });

  it("treats missing scenario files as transparent fallthrough", async () => {
    const directory = await mkdtemp(
      join(tmpdir(), "definitely-fine-scenario-"),
    );

    try {
      const runtime = createRuntime<DemoContract>({
        directory,
      });
      const generateId = (prefix: string) => `${prefix}-missing`;

      const wrappedGenerateId = runWithRuntimeScenarioContext(
        { scenarioId: "missing-scenario" },
        () => {
          return runtime.wrapSyncFunction("generateId", generateId);
        },
      );

      expect(wrappedGenerateId("missing")).toBe("missing-missing");
    } finally {
      await rm(directory, { force: true, recursive: true });
    }
  });

  it("keeps the initial missing-file fallthrough cached until eviction", async () => {
    const directory = await mkdtemp(
      join(tmpdir(), "definitely-fine-scenario-"),
    );

    try {
      const runtime = createRuntime<DemoContract>({
        directory,
      });
      const generateId = (prefix: string) => `${prefix}-missing-forever`;

      const wrappedGenerateId = runWithRuntimeScenarioContext(
        { scenarioId: "missing-forever" },
        () => {
          return runtime.wrapSyncFunction("generateId", generateId);
        },
      );

      expect(
        runWithRuntimeScenarioContext({ scenarioId: "missing-forever" }, () => {
          return wrappedGenerateId("missing");
        }),
      ).toBe("missing-missing-forever");

      await writePersistedScenario(directory, "missing-forever");

      expect(
        runWithRuntimeScenarioContext({ scenarioId: "missing-forever" }, () => {
          return wrappedGenerateId("missing");
        }),
      ).toBe("missing-missing-forever");
    } finally {
      await rm(directory, { force: true, recursive: true });
    }
  });

  it("reloads evicted missing-file entries on a later call", async () => {
    const directory = await mkdtemp(
      join(tmpdir(), "definitely-fine-scenario-"),
    );

    try {
      const runtime = createRuntime<DemoContract>({
        directory,
        cache: { ttlMs: 1 },
      });
      const generateId = (prefix: string) => `${prefix}-missing-ttl`;

      const wrappedGenerateId = runWithRuntimeScenarioContext(
        { scenarioId: "missing-ttl" },
        () => {
          return runtime.wrapSyncFunction("generateId", generateId);
        },
      );

      expect(
        runWithRuntimeScenarioContext({ scenarioId: "missing-ttl" }, () => {
          return wrappedGenerateId("missing");
        }),
      ).toBe("missing-missing-ttl");

      await writeFile(join(directory, "missing-ttl.json"), "{not json");
      await new Promise((resolve) => setTimeout(resolve, 5));

      expect(() =>
        runWithRuntimeScenarioContext({ scenarioId: "missing-ttl" }, () => {
          wrappedGenerateId("missing");
        }),
      ).toThrowError(/persisted scenario data/i);
    } finally {
      await rm(directory, { force: true, recursive: true });
    }
  });

  it("reloads evicted missing-file entries into active interception", async () => {
    const directory = await mkdtemp(
      join(tmpdir(), "definitely-fine-scenario-"),
    );

    try {
      const runtime = createRuntime<DemoContract>({
        directory,
        cache: { ttlMs: 1 },
      });
      const generateId = (prefix: string) => `${prefix}-missing-ttl-valid`;

      const wrappedGenerateId = runWithRuntimeScenarioContext(
        { scenarioId: "missing-ttl-valid" },
        () => {
          return runtime.wrapSyncFunction("generateId", generateId);
        },
      );

      expect(
        runWithRuntimeScenarioContext(
          { scenarioId: "missing-ttl-valid" },
          () => {
            return wrappedGenerateId("missing");
          },
        ),
      ).toBe("missing-missing-ttl-valid");

      await writePersistedScenario(directory, "missing-ttl-valid");
      await new Promise((resolve) => setTimeout(resolve, 5));

      expect(wrappedGenerateId).not.toBe(generateId);
      expect(
        runWithRuntimeScenarioContext(
          { scenarioId: "missing-ttl-valid" },
          () => {
            return wrappedGenerateId("cache");
          },
        ),
      ).toBe("generated-1");
    } finally {
      await rm(directory, { force: true, recursive: true });
    }
  });

  it("falls through after disposing a saved whole-service scenario once its cache entry is evicted", async () => {
    const directory = await mkdtemp(
      join(tmpdir(), "definitely-fine-scenario-"),
    );

    try {
      const scenario = createScenario<DemoContract>({ directory });

      scenario.service("math").method("double").onCall(1).returns(99);
      await scenario.save();

      const runtime = createRuntime<DemoContract>({
        directory,
        cache: { ttlMs: 1 },
      });
      const wrappedMath = runWithRuntimeScenarioContext(
        { scenarioId: scenario.id },
        () => {
          return runtime.wrapSyncService("math", new MathService());
        },
      );
      const wrappedDouble = wrappedMath.double;
      const scenarioPath = join(directory, `${scenario.id}.json`);

      expect(
        runWithRuntimeScenarioContext({ scenarioId: scenario.id }, () => {
          return wrappedDouble({ value: 2 });
        }),
      ).toBe(99);

      await scenario.dispose();
      await new Promise((resolve) => setTimeout(resolve, 5));

      expect(
        runWithRuntimeScenarioContext({ scenarioId: scenario.id }, () => {
          return wrappedDouble({ value: 2 });
        }),
      ).toBe(4);

      await writeFile(scenarioPath, "{not json");
      await new Promise((resolve) => setTimeout(resolve, 5));

      expect(() =>
        runWithRuntimeScenarioContext({ scenarioId: scenario.id }, () => {
          wrappedDouble({ value: 2 });
        }),
      ).toThrowError(/persisted scenario data/i);
    } finally {
      await rm(directory, { force: true, recursive: true });
    }
  });

  it("keeps disabled runtimes transparent across disposed and malformed paths", async () => {
    const directory = await mkdtemp(
      join(tmpdir(), "definitely-fine-scenario-"),
    );

    try {
      const scenario = createScenario<DemoContract>({ directory });

      scenario.service("math").method("double").onCall(1).returns(99);
      await scenario.save();
      await scenario.dispose();
      await writeFile(join(directory, `${scenario.id}.json`), "{not json");

      const runtime = createRuntime<DemoContract>({
        enabled: false,
        directory,
        cache: { ttlMs: 1 },
      });
      const mathService = new MathService();
      const generateId = (prefix: string) => `${prefix}-disabled-reload`;

      expect(runtime.wrapSyncService("math", mathService)).toBe(mathService);
      expect(runtime.wrapSyncFunction("generateId", generateId)).toBe(
        generateId,
      );
    } finally {
      await rm(directory, { force: true, recursive: true });
    }
  });

  it("saves a scenario as {scenarioId}.json with serialized rules", async () => {
    const directory = await mkdtemp(
      join(tmpdir(), "definitely-fine-scenario-"),
    );

    try {
      const scenario = createScenario<DemoContract>({ directory });

      scenario.fn("generateId").onCall(1).returns("generated-1");
      scenario
        .service("payments")
        .method("authorize")
        .onCall(2)
        .throwsMessage("blocked");
      scenario
        .fn("generateId")
        .onCall(3)
        .throwsFactory("paymentDeclined", { reason: "duplicate" });

      await scenario.save();

      const files = await readdir(directory);

      expect(files).toHaveLength(1);
      expect(files).toEqual([`${scenario.id}.json`]);

      const [savedFile] = files;

      if (!savedFile) {
        throw new Error("expected scenario save() to create one file");
      }

      const savedScenario = parseSerializedScenario(
        await readFile(join(directory, savedFile), "utf8"),
      );

      expect(savedScenario).toEqual({
        id: scenario.id,
        version: 1,
        createdAt: expect.any(String),
        rules: [
          {
            target: { kind: "function", function: "generateId" },
            callNumber: 1,
            action: { kind: "return", value: "generated-1" },
          },
          {
            target: {
              kind: "service-method",
              service: "payments",
              method: "authorize",
            },
            callNumber: 2,
            action: { kind: "throw-message", message: "blocked" },
          },
          {
            target: { kind: "function", function: "generateId" },
            callNumber: 3,
            action: {
              kind: "throw-factory",
              factory: "paymentDeclined",
              input: { reason: "duplicate" },
            },
          },
        ],
      });
      expect(savedScenario.createdAt).not.toHaveLength(0);
      expect(new Date(savedScenario.createdAt).toISOString()).toBe(
        savedScenario.createdAt,
      );
    } finally {
      await rm(directory, { force: true, recursive: true });
    }
  });

  it("disposes a saved scenario idempotently", async () => {
    const directory = await mkdtemp(
      join(tmpdir(), "definitely-fine-scenario-"),
    );

    try {
      const scenario = createScenario<DemoContract>({ directory });

      scenario.fn("generateId").onCall(1).returns("generated-1");

      await scenario.save();

      const scenarioPath = join(directory, `${scenario.id}.json`);

      await expect(readFile(scenarioPath, "utf8")).resolves.toContain(
        `"id": "${scenario.id}"`,
      );

      await expect(scenario.dispose()).resolves.toBeUndefined();
      await expect(readFile(scenarioPath, "utf8")).rejects.toMatchObject({
        code: "ENOENT",
      });

      await expect(scenario.dispose()).resolves.toBeUndefined();
      await expect(readFile(scenarioPath, "utf8")).rejects.toMatchObject({
        code: "ENOENT",
      });
    } finally {
      await rm(directory, { force: true, recursive: true });
    }
  });

  it("rejects persisted scenarios with an invalid top-level shape", async () => {
    const directory = await mkdtemp(
      join(tmpdir(), "definitely-fine-scenario-"),
    );

    try {
      await writeFile(
        join(directory, "scenario-invalid.json"),
        JSON.stringify({ id: "scenario-invalid", version: 1 }),
      );

      const runtime = createRuntime<DemoContract>({
        directory,
      });

      const wrappedGenerateId = runtime.wrapSyncFunction(
        "generateId",
        (prefix: string) => prefix,
      );

      expect(() =>
        runWithRuntimeScenarioContext(
          { scenarioId: "scenario-invalid" },
          () => {
            wrappedGenerateId("order");
          },
        ),
      ).toThrowError(/persisted scenario data/i);
    } finally {
      await rm(directory, { force: true, recursive: true });
    }
  });

  it("rejects persisted scenarios with an invalid serialized rule", async () => {
    const directory = await mkdtemp(
      join(tmpdir(), "definitely-fine-scenario-"),
    );

    try {
      await writeFile(
        join(directory, "scenario-invalid-rule.json"),
        JSON.stringify({
          id: "scenario-invalid-rule",
          version: 1,
          createdAt: new Date().toISOString(),
          rules: [
            {
              target: { kind: "function", function: "generateId" },
              callNumber: 1,
              action: { kind: "throw-message" },
            },
          ],
        }),
      );

      const runtime = createRuntime<DemoContract>({
        directory,
      });

      const wrappedGenerateId = runtime.wrapSyncFunction(
        "generateId",
        (prefix: string) => prefix,
      );

      expect(() =>
        runWithRuntimeScenarioContext(
          { scenarioId: "scenario-invalid-rule" },
          () => {
            wrappedGenerateId("order");
          },
        ),
      ).toThrowError(/persisted scenario data/i);
    } finally {
      await rm(directory, { force: true, recursive: true });
    }
  });

  it("rejects persisted scenarios whose serialized id mismatches the filename", async () => {
    const directory = await mkdtemp(
      join(tmpdir(), "definitely-fine-scenario-"),
    );

    try {
      await writeFile(
        join(directory, "scenario-mismatch.json"),
        JSON.stringify({
          id: "different-id",
          version: 1,
          createdAt: new Date().toISOString(),
          rules: [],
        }),
      );

      const runtime = createRuntime<DemoContract>({
        directory,
      });

      const wrappedGenerateId = runtime.wrapSyncFunction(
        "generateId",
        (prefix: string) => prefix,
      );

      expect(() =>
        runWithRuntimeScenarioContext(
          { scenarioId: "scenario-mismatch" },
          () => {
            wrappedGenerateId("order");
          },
        ),
      ).toThrowError(/persisted scenario data/i);
    } finally {
      await rm(directory, { force: true, recursive: true });
    }
  });
});
