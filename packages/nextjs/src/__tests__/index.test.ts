import { execFile } from "node:child_process";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";

import {
  assertType,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from "vitest";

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
const repoRoot = fileURLToPath(new URL("../../../..", import.meta.url));

let builtCorePackagePromise: Promise<void> | undefined;

async function buildCorePackageEntrypoint(): Promise<void> {
  await execFileAsync("pnpm", ["--filter", "definitely-fine", "build"], {
    cwd: repoRoot,
  });
}

async function buildPackageEntrypoint(): Promise<void> {
  await execFileAsync(
    "pnpm",
    ["--filter", "@definitely-fine/nextjs", "build"],
    {
      cwd: repoRoot,
    },
  );
}

async function ensureCorePackageEntrypoint(): Promise<void> {
  builtCorePackagePromise ??= buildCorePackageEntrypoint();

  await builtCorePackagePromise;
}

async function resetCorePackageEntrypoint(): Promise<void> {
  await rm(
    fileURLToPath(new URL("../../../definitely-fine/dist", import.meta.url)),
    {
      force: true,
      recursive: true,
    },
  );

  builtCorePackagePromise = undefined;
}

async function importCorePackageEntrypoint(): Promise<
  typeof import("definitely-fine")
> {
  await ensureCorePackageEntrypoint();

  const packageName = "definitely-fine";

  return import(packageName);
}

async function importPackageEntrypoint(): Promise<
  typeof import("../index.js")
> {
  const packageName = "@definitely-fine/nextjs";

  return import(packageName);
}

async function importSourcePackageEntrypoint(): Promise<
  typeof import("../index.js")
> {
  await ensureCorePackageEntrypoint();

  const entrypointPath = "../index.js";

  return import(entrypointPath);
}

async function loadNextjsModules(): Promise<{
  core: typeof import("definitely-fine");
  nextjs: typeof import("../index.js");
}> {
  const [core, nextjs] = await Promise.all([
    importCorePackageEntrypoint(),
    importSourcePackageEntrypoint(),
  ]);

  return { core, nextjs };
}

beforeAll(async () => {
  await ensureCorePackageEntrypoint();
});

beforeEach(() => {
  headersMock.mockReset();
});

describe("nextjs header helpers", () => {
  it("smoke imports the published package entrypoint", async () => {
    await resetCorePackageEntrypoint();
    await ensureCorePackageEntrypoint();
    await buildPackageEntrypoint();

    const mod = await importPackageEntrypoint();
    const { nextjs } = await loadNextjsModules();

    expect(Object.keys(mod).sort()).toEqual([
      "DEFINITELY_FINE_SCENARIO_HEADER",
      "getScenarioIdFromHeaders",
      "getScenarioIdFromRequest",
      "withDefinitelyFineScenario",
      "withDefinitelyFineServerAction",
    ]);
    expect(mod.DEFINITELY_FINE_SCENARIO_HEADER).toBe(
      nextjs.DEFINITELY_FINE_SCENARIO_HEADER,
    );
    expect(typeof mod.getScenarioIdFromHeaders).toBe("function");
    expect(typeof mod.getScenarioIdFromRequest).toBe("function");
    expect(typeof mod.withDefinitelyFineScenario).toBe("function");
    expect(typeof mod.withDefinitelyFineServerAction).toBe("function");
  });

  it("typechecks the exported adapter surface", async () => {
    const { nextjs } = await loadNextjsModules();

    assertType<string>(nextjs.DEFINITELY_FINE_SCENARIO_HEADER);
    assertType<(headers: Headers) => string | undefined>(
      nextjs.getScenarioIdFromHeaders,
    );
    assertType<(request: Request) => string | undefined>(
      nextjs.getScenarioIdFromRequest,
    );
    assertType<(request: Request, context: RouteContext) => Promise<Response>>(
      nextjs.withDefinitelyFineScenario<RouteContext, Promise<Response>>(
        async (_request: Request, context: RouteContext) => {
          return Response.json(context.params);
        },
      ),
    );
    assertType<
      (input: { orderId: string }, attempt: number) => Promise<{ ok: true }>
    >(
      nextjs.withDefinitelyFineServerAction(
        async (_input: { orderId: string }, _attempt: number) => {
          return { ok: true };
        },
      ),
    );
  });

  it("returns the raw scenario id from headers", async () => {
    const { nextjs } = await loadNextjsModules();
    const headers = new Headers([
      [nextjs.DEFINITELY_FINE_SCENARIO_HEADER, "scenario-a"],
    ]);

    expect(nextjs.getScenarioIdFromHeaders(headers)).toBe("scenario-a");
  });

  it("returns undefined when the scenario header is missing", async () => {
    const { nextjs } = await loadNextjsModules();
    const headers = new Headers();

    expect(nextjs.getScenarioIdFromHeaders(headers)).toBeUndefined();
  });

  it("reads the raw scenario id from a request", async () => {
    const { nextjs } = await loadNextjsModules();
    const request = new Request("https://example.test/api/demo", {
      headers: {
        [nextjs.DEFINITELY_FINE_SCENARIO_HEADER]: "scenario-b",
      },
    });

    expect(nextjs.getScenarioIdFromRequest(request)).toBe("scenario-b");
  });

  it("returns undefined when a request does not include the scenario header", async () => {
    const { nextjs } = await loadNextjsModules();
    const request = new Request("https://example.test/api/demo");

    expect(nextjs.getScenarioIdFromRequest(request)).toBeUndefined();
  });

  it("runs a route handler inside the scenario context from the request header", async () => {
    const { core, nextjs } = await loadNextjsModules();
    const wrappedHandler = nextjs.withDefinitelyFineScenario<
      RouteContext,
      Promise<Response>
    >(async (_request: Request, _context: RouteContext) => {
      expect(core.getRuntimeScenarioId()).toBe("scenario-c");

      await Promise.resolve();

      expect(core.getRuntimeScenarioId()).toBe("scenario-c");

      return new Response("ok");
    });

    const response = await wrappedHandler(
      new Request("https://example.test/api/demo", {
        headers: {
          [nextjs.DEFINITELY_FINE_SCENARIO_HEADER]: "scenario-c",
        },
      }),
      { params: { slug: "demo" } },
    );

    await expect(response.text()).resolves.toBe("ok");
    expect(core.getRuntimeScenarioId()).toBeUndefined();
  });

  it("passes through transparently when the request does not include the scenario header", async () => {
    const { core, nextjs } = await loadNextjsModules();
    const expectedResponse = new Response("plain");
    const request = new Request("https://example.test/api/demo");
    const routeContext: RouteContext = { params: { slug: "demo" } };
    const wrappedHandler = nextjs.withDefinitelyFineScenario<
      RouteContext,
      Promise<Response>
    >(async (actualRequest: Request, actualContext: RouteContext) => {
      expect(core.getRuntimeScenarioId()).toBeUndefined();
      expect(actualRequest).toBe(request);
      expect(actualContext).toBe(routeContext);

      return expectedResponse;
    });

    const response = await wrappedHandler(request, routeContext);

    expect(response).toBe(expectedResponse);
    expect(core.getRuntimeScenarioId()).toBeUndefined();
  });

  it("does not mutate the incoming request or route context", async () => {
    const { nextjs } = await loadNextjsModules();
    const request = new Request("https://example.test/api/demo", {
      headers: {
        [nextjs.DEFINITELY_FINE_SCENARIO_HEADER]: "scenario-d",
      },
    });
    const routeContext: RouteContext = { params: { slug: "demo" } };
    const wrappedHandler = nextjs.withDefinitelyFineScenario<
      RouteContext,
      Promise<Response>
    >(async (actualRequest: Request, actualContext: RouteContext) => {
      expect(
        actualRequest.headers.get(nextjs.DEFINITELY_FINE_SCENARIO_HEADER),
      ).toBe("scenario-d");
      expect(actualContext).toEqual({ params: { slug: "demo" } });

      return new Response("ok");
    });

    await wrappedHandler(request, routeContext);

    expect(request.headers.get(nextjs.DEFINITELY_FINE_SCENARIO_HEADER)).toBe(
      "scenario-d",
    );
    expect(routeContext).toEqual({ params: { slug: "demo" } });
  });

  it("runs a server action inside the scenario context from next headers", async () => {
    const { core, nextjs } = await loadNextjsModules();
    const payload = { orderId: "123" };
    const wrappedAction = nextjs.withDefinitelyFineServerAction(
      async (actualPayload: { orderId: string }, attempt: number) => {
        expect(actualPayload).toBe(payload);
        expect(attempt).toBe(2);
        expect(core.getRuntimeScenarioId()).toBe("scenario-e");

        await Promise.resolve();

        expect(core.getRuntimeScenarioId()).toBe("scenario-e");

        return { ok: true, scenarioId: core.getRuntimeScenarioId() };
      },
    );

    headersMock.mockResolvedValue(
      new Headers([[nextjs.DEFINITELY_FINE_SCENARIO_HEADER, "scenario-e"]]),
    );

    const result = await wrappedAction(payload, 2);

    expect(result).toEqual({ ok: true, scenarioId: "scenario-e" });
    expect(core.getRuntimeScenarioId()).toBeUndefined();
  });

  it("passes through a server action transparently when next headers do not include the scenario header", async () => {
    const { core, nextjs } = await loadNextjsModules();
    const expectedResult = { ok: true };
    const payload = { orderId: "456" };
    const wrappedAction = nextjs.withDefinitelyFineServerAction(
      async (actualPayload: { orderId: string }) => {
        expect(actualPayload).toBe(payload);
        expect(core.getRuntimeScenarioId()).toBeUndefined();

        return expectedResult;
      },
    );

    headersMock.mockResolvedValue(new Headers());

    const result = await wrappedAction(payload);

    expect(result).toBe(expectedResult);
    expect(core.getRuntimeScenarioId()).toBeUndefined();
  });

  it("cleans up ambient scenario context after a wrapped server action throws", async () => {
    const { core, nextjs } = await loadNextjsModules();
    const wrappedAction = nextjs.withDefinitelyFineServerAction(async () => {
      expect(core.getRuntimeScenarioId()).toBe("scenario-f");

      throw new Error("boom");
    });

    headersMock.mockResolvedValue(
      new Headers([[nextjs.DEFINITELY_FINE_SCENARIO_HEADER, "scenario-f"]]),
    );

    await expect(wrappedAction()).rejects.toThrow("boom");
    expect(core.getRuntimeScenarioId()).toBeUndefined();
  });

  it("lets a reused runtime follow route-handler scenario context without leaking it afterward", async () => {
    const { core, nextjs } = await loadNextjsModules();
    const directory = await mkdtemp(join(tmpdir(), "definitely-fine-nextjs-"));

    try {
      const scenario = core.createScenario<DemoContract>({ directory });

      scenario.fn("generateId").onCall(1).returns("scenario-order");
      await scenario.save();

      const runtime = core.createRuntime<DemoContract>({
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
      const wrappedHandler = nextjs.withDefinitelyFineScenario<
        RouteContext,
        Promise<Response>
      >(async (_request: Request, context: RouteContext) => {
        await new Promise((resolve) => setTimeout(resolve, 0));

        expect(core.getRuntimeScenarioId()).toBe(scenario.id);
        expect(wrappedGenerateId(context.params.slug)).toBe("scenario-order");

        return new Response("ok");
      });

      const response = await wrappedHandler(
        new Request("https://example.test/api/demo", {
          headers: {
            [nextjs.DEFINITELY_FINE_SCENARIO_HEADER]: scenario.id,
          },
        }),
        { params: { slug: "order" } },
      );

      await expect(response.text()).resolves.toBe("ok");
      expect(core.getRuntimeScenarioId()).toBeUndefined();
      expect(wrappedGenerateId("fallback")).toBe("fallback-1");
      expect(generateIdCalls).toBe(1);
    } finally {
      await rm(directory, { force: true, recursive: true });
    }
  });
});
