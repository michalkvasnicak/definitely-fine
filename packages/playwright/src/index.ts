import { createScenario as createCoreScenario } from "definitely-fine";

import type { BrowserContextOptions } from "@playwright/test";
import type {
  ScenarioBuilder,
  ScenarioOptions,
  SutContract,
} from "definitely-fine";

type BrowserContextFactory<TBrowserContext> = {
  newContext(options?: BrowserContextOptions): Promise<TBrowserContext>;
};

type BrowserPageFactory<TPage> = {
  newPage(): Promise<TPage>;
};

/**
 * Playwright-aware scenario builder that can create preconfigured browser contexts.
 * @public
 */
export type PlaywrightScenario<TContract extends SutContract> =
  ScenarioBuilder<TContract> & {
    /**
     * Header name used to activate the persisted scenario at runtime.
     */
    readonly headerName: string;
    /**
     * Request headers that activate the persisted scenario in browser-driven tests.
     */
    readonly headers: Record<string, string>;
    /**
     * Creates a new browser context with the scenario header already applied.
     */
    createContext<TBrowserContext>(
      browser: BrowserContextFactory<TBrowserContext>,
      options?: BrowserContextOptions,
    ): Promise<TBrowserContext>;
    /**
     * Creates a new page from a browser context that already includes the scenario header.
     */
    createPage<TPage, TBrowserContext extends BrowserPageFactory<TPage>>(
      browser: BrowserContextFactory<TBrowserContext>,
      options?: BrowserContextOptions,
    ): Promise<TPage>;
  };

/**
 * Options for creating a Playwright-aware definitely-fine scenario.
 * @public
 *
 * @example
 * ```ts
 * import { createScenario } from "@definitely-fine/playwright";
 *
 * const scenario = createScenario({
 *   directory: ".definitely-fine",
 *   headerName: "x-scenario-id",
 * });
 * ```
 */
export type CreatePlaywrightScenarioOptions = ScenarioOptions & {
  /**
   * Header name used to activate the saved scenario in browser requests.
   */
  headerName: string;
};

function mergeScenarioHeaders(
  extraHTTPHeaders: BrowserContextOptions["extraHTTPHeaders"],
  scenarioHeaders: Record<string, string>,
): Record<string, string> {
  const mergedHeaders = new Headers(extraHTTPHeaders);

  for (const [name, value] of Object.entries(scenarioHeaders)) {
    mergedHeaders.set(name, value);
  }

  return Object.fromEntries(mergedHeaders.entries());
}

function createPlaywrightScenarioHelpers<TContract extends SutContract>(
  scenario: ScenarioBuilder<TContract>,
  headerName: string,
) {
  const headers = {
    [headerName]: scenario.id,
  };

  return {
    headerName,
    headers,
    async createContext<TBrowserContext>(
      browser: BrowserContextFactory<TBrowserContext>,
      options: BrowserContextOptions = {},
    ): Promise<TBrowserContext> {
      return browser.newContext({
        ...options,
        extraHTTPHeaders: mergeScenarioHeaders(
          options.extraHTTPHeaders,
          headers,
        ),
      });
    },
    async createPage<TPage, TBrowserContext extends BrowserPageFactory<TPage>>(
      browser: BrowserContextFactory<TBrowserContext>,
      options: BrowserContextOptions = {},
    ): Promise<TPage> {
      const context = await this.createContext(browser, options);

      return context.newPage();
    },
  };
}

/**
 * Creates a definitely-fine scenario builder with helpers for Playwright browser contexts.
 * @public
 *
 * @example
 * ```ts
 * import { test } from "@playwright/test";
 * import { createScenario } from "@definitely-fine/playwright";
 *
 * test("uses a scenario-backed page", async ({ browser }) => {
 *   const scenario = createScenario({
 *     directory: ".definitely-fine",
 *     headerName: "x-scenario-id",
 *   });
 *
 *   await scenario.save();
 *
 *   const page = await scenario.createPage(browser);
 *   await page.goto("/");
 * });
 * ```
 */
export function createScenario<TContract extends SutContract>(
  options: CreatePlaywrightScenarioOptions,
): PlaywrightScenario<TContract> {
  const scenario = createCoreScenario<TContract>(options);

  return Object.assign(
    scenario,
    createPlaywrightScenarioHelpers(scenario, options.headerName),
  );
}
