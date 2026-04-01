import { execFile } from "node:child_process";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";

import { assertType, beforeEach, describe, expect, it, vi } from "vitest";

const { headersMock } = vi.hoisted(() => {
  return {
    headersMock: vi.fn(),
  };
});

vi.mock("next/headers", () => {
  return {
    headers: headersMock,
  };
});

import {
  createRuntime,
  createScenario,
  getRuntimeScenarioId,
} from "definitely-fine";

import {
  DEFINITELY_FINE_SCENARIO_HEADER,
  getScenarioIdFromHeaders,
  getScenarioIdFromRequest,
  withDefinitelyFineServerAction,
  withDefinitelyFineScenario,
} from "../index.js";

type RouteContext = {
  params: {
    slug: string;
  };
};

type DemoContract = {
  services: Record<string, never>;
  functions: {
    generateId(prefix: string): string;
  };
  errors: Record<string, never>;
};

const execFileAsync = promisify(execFile);

async function buildPackageEntrypoint(): Promise<void> {
  await execFileAsync(
    "pnpm",
    ["--filter", "@definitely-fine/nextjs", "build"],
    {
      cwd: fileURLToPath(new URL("../../../..", import.meta.url)),
    },
  );
}

async function importPackageEntrypoint(): Promise<
  typeof import("../index.js")
> {
  return import("@definitely-fine/nextjs");
}

beforeEach(() => {
  headersMock.mockReset();
});

describe("nextjs header helpers", () => {
  it("smoke imports the published package entrypoint", async () => {
    await buildPackageEntrypoint();

    const mod = await importPackageEntrypoint();

    expect(Object.keys(mod).sort()).toEqual([
      "DEFINITELY_FINE_SCENARIO_HEADER",
      "getScenarioIdFromHeaders",
      "getScenarioIdFromRequest",
      "withDefinitelyFineScenario",
      "withDefinitelyFineServerAction",
    ]);
    expect(mod.DEFINITELY_FINE_SCENARIO_HEADER).toBe(
      DEFINITELY_FINE_SCENARIO_HEADER,
    );
    expect(typeof mod.getScenarioIdFromHeaders).toBe("function");
    expect(typeof mod.getScenarioIdFromRequest).toBe("function");
    expect(typeof mod.withDefinitelyFineScenario).toBe("function");
    expect(typeof mod.withDefinitelyFineServerAction).toBe("function");
  });

  it("typechecks the exported adapter surface", () => {
    assertType<string>(DEFINITELY_FINE_SCENARIO_HEADER);
    assertType<(headers: Headers) => string | undefined>(
      getScenarioIdFromHeaders,
    );
    assertType<(request: Request) => string | undefined>(
      getScenarioIdFromRequest,
    );
    assertType<(request: Request, context: RouteContext) => Promise<Response>>(
      withDefinitelyFineScenario<RouteContext, Promise<Response>>(
        async (_request: Request, context: RouteContext) => {
          return Response.json(context.params);
        },
      ),
    );
    assertType<
      (input: { orderId: string }, attempt: number) => Promise<{ ok: true }>
    >(
      withDefinitelyFineServerAction(
        async (_input: { orderId: string }, _attempt: number) => {
          return { ok: true };
        },
      ),
    );
  });

  it("returns the raw scenario id from headers", () => {
    const headers = new Headers([
      [DEFINITELY_FINE_SCENARIO_HEADER, "scenario-a"],
    ]);

    expect(getScenarioIdFromHeaders(headers)).toBe("scenario-a");
  });

  it("returns undefined when the scenario header is missing", () => {
    const headers = new Headers();

    expect(getScenarioIdFromHeaders(headers)).toBeUndefined();
  });

  it("reads the raw scenario id from a request", () => {
    const request = new Request("https://example.test/api/demo", {
      headers: {
        [DEFINITELY_FINE_SCENARIO_HEADER]: "scenario-b",
      },
    });

    expect(getScenarioIdFromRequest(request)).toBe("scenario-b");
  });

  it("returns undefined when a request does not include the scenario header", () => {
    const request = new Request("https://example.test/api/demo");

    expect(getScenarioIdFromRequest(request)).toBeUndefined();
  });

  it("runs a route handler inside the scenario context from the request header", async () => {
    const wrappedHandler = withDefinitelyFineScenario<
      RouteContext,
      Promise<Response>
    >(async (_request: Request, _context: RouteContext) => {
      expect(getRuntimeScenarioId()).toBe("scenario-c");

      await Promise.resolve();

      expect(getRuntimeScenarioId()).toBe("scenario-c");

      return new Response("ok");
    });

    const response = await wrappedHandler(
      new Request("https://example.test/api/demo", {
        headers: {
          [DEFINITELY_FINE_SCENARIO_HEADER]: "scenario-c",
        },
      }),
      { params: { slug: "demo" } },
    );

    await expect(response.text()).resolves.toBe("ok");
    expect(getRuntimeScenarioId()).toBeUndefined();
  });

  it("passes through transparently when the request does not include the scenario header", async () => {
    const expectedResponse = new Response("plain");
    const request = new Request("https://example.test/api/demo");
    const routeContext: RouteContext = { params: { slug: "demo" } };
    const wrappedHandler = withDefinitelyFineScenario<
      RouteContext,
      Promise<Response>
    >(async (actualRequest: Request, actualContext: RouteContext) => {
      expect(getRuntimeScenarioId()).toBeUndefined();
      expect(actualRequest).toBe(request);
      expect(actualContext).toBe(routeContext);

      return expectedResponse;
    });

    const response = await wrappedHandler(request, routeContext);

    expect(response).toBe(expectedResponse);
    expect(getRuntimeScenarioId()).toBeUndefined();
  });

  it("does not mutate the incoming request or route context", async () => {
    const request = new Request("https://example.test/api/demo", {
      headers: {
        [DEFINITELY_FINE_SCENARIO_HEADER]: "scenario-d",
      },
    });
    const routeContext: RouteContext = { params: { slug: "demo" } };
    const wrappedHandler = withDefinitelyFineScenario<
      RouteContext,
      Promise<Response>
    >(async (actualRequest: Request, actualContext: RouteContext) => {
      expect(actualRequest.headers.get(DEFINITELY_FINE_SCENARIO_HEADER)).toBe(
        "scenario-d",
      );
      expect(actualContext).toEqual({ params: { slug: "demo" } });

      return new Response("ok");
    });

    await wrappedHandler(request, routeContext);

    expect(request.headers.get(DEFINITELY_FINE_SCENARIO_HEADER)).toBe(
      "scenario-d",
    );
    expect(routeContext).toEqual({ params: { slug: "demo" } });
  });

  it("runs a server action inside the scenario context from next headers", async () => {
    const payload = { orderId: "123" };
    const wrappedAction = withDefinitelyFineServerAction(
      async (actualPayload: { orderId: string }, attempt: number) => {
        expect(actualPayload).toBe(payload);
        expect(attempt).toBe(2);
        expect(getRuntimeScenarioId()).toBe("scenario-e");

        await Promise.resolve();

        expect(getRuntimeScenarioId()).toBe("scenario-e");

        return { ok: true, scenarioId: getRuntimeScenarioId() };
      },
    );

    headersMock.mockResolvedValue(
      new Headers([[DEFINITELY_FINE_SCENARIO_HEADER, "scenario-e"]]),
    );

    const result = await wrappedAction(payload, 2);

    expect(result).toEqual({ ok: true, scenarioId: "scenario-e" });
    expect(getRuntimeScenarioId()).toBeUndefined();
  });

  it("passes through a server action transparently when next headers do not include the scenario header", async () => {
    const expectedResult = { ok: true };
    const payload = { orderId: "456" };
    const wrappedAction = withDefinitelyFineServerAction(
      async (actualPayload: { orderId: string }) => {
        expect(actualPayload).toBe(payload);
        expect(getRuntimeScenarioId()).toBeUndefined();

        return expectedResult;
      },
    );

    headersMock.mockResolvedValue(new Headers());

    const result = await wrappedAction(payload);

    expect(result).toBe(expectedResult);
    expect(getRuntimeScenarioId()).toBeUndefined();
  });

  it("cleans up ambient scenario context after a wrapped server action throws", async () => {
    const wrappedAction = withDefinitelyFineServerAction(async () => {
      expect(getRuntimeScenarioId()).toBe("scenario-f");

      throw new Error("boom");
    });

    headersMock.mockResolvedValue(
      new Headers([[DEFINITELY_FINE_SCENARIO_HEADER, "scenario-f"]]),
    );

    await expect(wrappedAction()).rejects.toThrow("boom");
    expect(getRuntimeScenarioId()).toBeUndefined();
  });

  it("lets a reused runtime follow route-handler scenario context without leaking it afterward", async () => {
    const directory = await mkdtemp(join(tmpdir(), "definitely-fine-nextjs-"));

    try {
      const scenario = createScenario<DemoContract>({ directory });

      scenario.fn("generateId").onCall(1).returns("scenario-order");
      await scenario.save();

      const runtime = createRuntime<DemoContract>({
        directory,
        cache: { policy: "cache-forever" },
      });
      let generateIdCalls = 0;

      function generateId(prefix: string): string {
        generateIdCalls += 1;

        return `${prefix}-${generateIdCalls}`;
      }

      const wrappedGenerateId = runtime.wrapSyncFunction(
        "generateId",
        generateId,
      );
      const wrappedHandler = withDefinitelyFineScenario<
        RouteContext,
        Promise<Response>
      >(async (_request: Request, context: RouteContext) => {
        await new Promise((resolve) => setTimeout(resolve, 0));

        expect(getRuntimeScenarioId()).toBe(scenario.id);
        expect(wrappedGenerateId(context.params.slug)).toBe("scenario-order");

        return new Response("ok");
      });

      const response = await wrappedHandler(
        new Request("https://example.test/api/demo", {
          headers: {
            [DEFINITELY_FINE_SCENARIO_HEADER]: scenario.id,
          },
        }),
        { params: { slug: "order" } },
      );

      await expect(response.text()).resolves.toBe("ok");
      expect(getRuntimeScenarioId()).toBeUndefined();
      expect(wrappedGenerateId("fallback")).toBe("fallback-1");
      expect(generateIdCalls).toBe(1);
    } finally {
      await rm(directory, { force: true, recursive: true });
    }
  });
});
