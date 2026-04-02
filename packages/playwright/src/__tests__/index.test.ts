import { assertType, describe, expect, it, vi } from "vitest";

type DemoContract = {
  services: Record<string, never>;
  functions: {
    generateId(prefix: string): string;
  };
  errors: Record<string, never>;
};

async function importSourcePackageEntrypoint(): Promise<
  typeof import("../index.js")
> {
  return import("../index.js");
}

const scenarioHeaderName = "x-test-scenario-id";

describe("playwright helper package", () => {
  it("typechecks the exported helper surface", async () => {
    const playwright = await importSourcePackageEntrypoint();
    const scenario = playwright.createScenario<DemoContract>({
      directory: ".tmp/scenarios",
      headerName: scenarioHeaderName,
    });

    assertType<string>(scenario.id);
    assertType<string>(scenario.headerName);
    assertType<Record<string, string>>(scenario.headers);
    assertType<Promise<{ pageId: string }>>(
      scenario.createPage({
        async newContext() {
          return {
            async newPage() {
              return { pageId: "demo" };
            },
          };
        },
      }),
    );
  });

  it("applies the definitely-fine scenario header to created browser contexts", async () => {
    const playwright = await importSourcePackageEntrypoint();
    const newContext = vi.fn(async () => {
      return {
        async newPage() {
          return { ok: true };
        },
      };
    });
    const scenario = playwright.createScenario<DemoContract>({
      directory: ".tmp/scenarios",
      headerName: scenarioHeaderName,
    });

    await scenario.createContext(
      { newContext },
      {
        extraHTTPHeaders: {
          authorization: "Bearer token",
        },
      },
    );

    expect(newContext).toHaveBeenCalledWith({
      extraHTTPHeaders: {
        authorization: "Bearer token",
        [scenarioHeaderName]: scenario.id,
      },
    });
  });

  it("returns the decorated scenario from the fluent builder chain", async () => {
    const playwright = await importSourcePackageEntrypoint();
    const scenario = playwright.createScenario<DemoContract>({
      directory: ".tmp/scenarios",
      headerName: "x-custom-scenario",
    });

    const chainedScenario = scenario
      .fn("generateId")
      .onCall(1)
      .returns("generated-1");

    expect(chainedScenario).toBe(scenario);
    expect(scenario.headerName).toBe("x-custom-scenario");
    expect(scenario.headers).toEqual({
      "x-custom-scenario": scenario.id,
    });
  });
});
