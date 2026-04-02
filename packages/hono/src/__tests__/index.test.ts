import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

import { Hono, type MiddlewareHandler } from "hono";
import { assertType, describe, expect, it } from "vitest";

type DemoContract = {
  services: Record<string, never>;
  functions: {
    generateId(prefix: string): string;
  };
  errors: Record<string, never>;
};

const repoRoot = fileURLToPath(new URL("../../../..", import.meta.url));
const coreSourceEntrypointPath = resolve(
  repoRoot,
  "packages/definitely-fine/src/index.ts",
);

async function importSourcePackageEntrypoint(): Promise<
  typeof import("../index.js")
> {
  return import("../index.js");
}

async function importCoreSourceEntrypoint(): Promise<
  typeof import("../../../definitely-fine/src/index.ts")
> {
  return import(coreSourceEntrypointPath);
}

async function loadHonoModules(): Promise<{
  core: typeof import("../../../definitely-fine/src/index.ts");
  honoAdapter: typeof import("../index.js");
}> {
  const [core, honoAdapter] = await Promise.all([
    importCoreSourceEntrypoint(),
    importSourcePackageEntrypoint(),
  ]);

  return { core, honoAdapter };
}

describe("hono header helpers", () => {
  it("typechecks the exported adapter surface", async () => {
    const { honoAdapter } = await loadHonoModules();
    const app = new Hono();

    assertType<string>(honoAdapter.DEFINITELY_FINE_SCENARIO_HEADER);
    assertType<(headers: Headers) => string | undefined>(
      honoAdapter.getScenarioIdFromHeaders,
    );
    assertType<(request: Request) => string | undefined>(
      honoAdapter.getScenarioIdFromRequest,
    );
    assertType<() => MiddlewareHandler>(
      honoAdapter.definitelyFineScenarioMiddleware,
    );

    const route = honoAdapter.withDefinitelyFineScenario((context) => {
      return context.text("ok");
    });

    app.get("/demo", route);
    app.use("*", honoAdapter.definitelyFineScenarioMiddleware());
  });

  it("returns the raw scenario id from headers", async () => {
    const { honoAdapter } = await loadHonoModules();
    const headers = new Headers([
      [honoAdapter.DEFINITELY_FINE_SCENARIO_HEADER, "scenario-a"],
    ]);

    expect(honoAdapter.getScenarioIdFromHeaders(headers)).toBe("scenario-a");
  });

  it("returns undefined when the scenario header is missing", async () => {
    const { honoAdapter } = await loadHonoModules();

    expect(honoAdapter.getScenarioIdFromHeaders(new Headers())).toBeUndefined();
  });

  it("reads the raw scenario id from a request", async () => {
    const { honoAdapter } = await loadHonoModules();
    const request = new Request("https://example.test/api/demo", {
      headers: {
        [honoAdapter.DEFINITELY_FINE_SCENARIO_HEADER]: "scenario-b",
      },
    });

    expect(honoAdapter.getScenarioIdFromRequest(request)).toBe("scenario-b");
  });

  it("reads the raw scenario id from a hono context", async () => {
    const { honoAdapter } = await loadHonoModules();
    const app = new Hono();

    app.get(
      "/demo",
      honoAdapter.withDefinitelyFineScenario((context) => {
        return context.text(
          honoAdapter.getScenarioIdFromContext(context) ?? "none",
        );
      }),
    );

    const response = await app.request("/demo", {
      headers: {
        [honoAdapter.DEFINITELY_FINE_SCENARIO_HEADER]: "scenario-c",
      },
    });

    await expect(response.text()).resolves.toBe("scenario-c");
  });

  it("runs a wrapped hono handler inside the scenario context from the request header", async () => {
    const { core, honoAdapter } = await loadHonoModules();
    const app = new Hono();

    app.get(
      "/demo",
      honoAdapter.withDefinitelyFineScenario(async (context) => {
        expect(core.getRuntimeScenarioId()).toBe("scenario-d");

        await Promise.resolve();

        expect(core.getRuntimeScenarioId()).toBe("scenario-d");

        return context.text("ok");
      }),
    );

    const response = await app.request("/demo", {
      headers: {
        [honoAdapter.DEFINITELY_FINE_SCENARIO_HEADER]: "scenario-d",
      },
    });

    await expect(response.text()).resolves.toBe("ok");
    expect(core.getRuntimeScenarioId()).toBeUndefined();
  });

  it("passes through transparently when the request does not include the scenario header", async () => {
    const { core, honoAdapter } = await loadHonoModules();
    const app = new Hono();

    app.get(
      "/demo",
      honoAdapter.withDefinitelyFineScenario((context) => {
        expect(core.getRuntimeScenarioId()).toBeUndefined();

        return context.text("plain");
      }),
    );

    const response = await app.request("/demo");

    await expect(response.text()).resolves.toBe("plain");
    expect(core.getRuntimeScenarioId()).toBeUndefined();
  });

  it("keeps scenario context across middleware next calls and clears it afterward", async () => {
    const { core, honoAdapter } = await loadHonoModules();
    const app = new Hono();

    app.use(
      "*",
      honoAdapter.withDefinitelyFineScenario(async (_context, next) => {
        expect(core.getRuntimeScenarioId()).toBe("scenario-e");

        await next();

        expect(core.getRuntimeScenarioId()).toBe("scenario-e");
      }),
    );
    app.get("/demo", (context) => {
      expect(core.getRuntimeScenarioId()).toBe("scenario-e");

      return context.text("middleware");
    });

    const response = await app.request("/demo", {
      headers: {
        [honoAdapter.DEFINITELY_FINE_SCENARIO_HEADER]: "scenario-e",
      },
    });

    await expect(response.text()).resolves.toBe("middleware");
    expect(core.getRuntimeScenarioId()).toBeUndefined();
  });

  it("provides dedicated middleware that activates scenario context for downstream routes", async () => {
    const { core, honoAdapter } = await loadHonoModules();
    const app = new Hono();

    app.use("*", honoAdapter.definitelyFineScenarioMiddleware());
    app.get("/alpha", (context) => {
      expect(core.getRuntimeScenarioId()).toBe("scenario-f");

      return context.text("alpha");
    });
    app.get("/beta", (context) => {
      expect(core.getRuntimeScenarioId()).toBe("scenario-f");

      return context.text("beta");
    });

    const alphaResponse = await app.request("/alpha", {
      headers: {
        [honoAdapter.DEFINITELY_FINE_SCENARIO_HEADER]: "scenario-f",
      },
    });
    const betaResponse = await app.request("/beta", {
      headers: {
        [honoAdapter.DEFINITELY_FINE_SCENARIO_HEADER]: "scenario-f",
      },
    });

    await expect(alphaResponse.text()).resolves.toBe("alpha");
    await expect(betaResponse.text()).resolves.toBe("beta");
    expect(core.getRuntimeScenarioId()).toBeUndefined();
  });

  it("lets a reused runtime follow hono scenario context without leaking it afterward", async () => {
    const { core, honoAdapter } = await loadHonoModules();
    const directory = await mkdtemp(join(tmpdir(), "definitely-fine-hono-"));

    try {
      const scenario = core.createScenario<DemoContract>({ directory });

      scenario.fn("generateId").onCall(1).returns("scenario-order");
      await scenario.save();

      const runtime = core.createRuntime<DemoContract>({ directory });
      let generateIdCalls = 0;

      function generateId(prefix: string): string {
        generateIdCalls += 1;

        return `${prefix}-${generateIdCalls}`;
      }

      const wrappedGenerateId = runtime.wrapSyncFunction(
        "generateId",
        generateId,
      );
      const app = new Hono();

      app.get(
        "/demo/:slug",
        honoAdapter.withDefinitelyFineScenario(async (context) => {
          const slug = context.req.param("slug");

          if (slug === undefined) {
            throw new Error("Expected slug route param.");
          }

          await new Promise((resolve) => setTimeout(resolve, 0));

          expect(core.getRuntimeScenarioId()).toBe(scenario.id);
          expect(wrappedGenerateId(slug)).toBe("scenario-order");

          return context.text("ok");
        }),
      );

      const response = await app.request("/demo/order", {
        headers: {
          [honoAdapter.DEFINITELY_FINE_SCENARIO_HEADER]: scenario.id,
        },
      });

      await expect(response.text()).resolves.toBe("ok");
      expect(core.getRuntimeScenarioId()).toBeUndefined();
      expect(wrappedGenerateId("fallback")).toBe("fallback-1");
      expect(generateIdCalls).toBe(1);
    } finally {
      await rm(directory, { force: true, recursive: true });
    }
  });
});
