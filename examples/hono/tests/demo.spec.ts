import { expect, test as baseTest } from "@playwright/test";
import { DEFINITELY_FINE_SCENARIO_HEADER } from "@definitely-fine/hono";
import {
  createScenario,
  type PlaywrightScenario,
} from "@definitely-fine/playwright";

import { type DemoContract } from "../src/demo-runtime.ts";

const test = baseTest.extend<{
  counterScenario: PlaywrightScenario<DemoContract>;
}>({
  counterScenario: async (_fixtures, use) => {
    const scenario = createScenario<DemoContract>({
      headerName: DEFINITELY_FINE_SCENARIO_HEADER,
    });

    try {
      await use(scenario);
    } finally {
      await scenario.dispose();
    }
  },
});

test("increments both counters without a scenario", async ({ page }) => {
  await page.goto("/");

  await page
    .getByRole("button", { name: "Increment with primary route" })
    .click();
  await page
    .getByRole("button", { name: "Increment with primary route" })
    .click();
  await page
    .getByRole("button", { name: "Increment with primary route" })
    .click();
  await expect(page.locator("#primary-count")).toHaveText("3");

  await page
    .getByRole("button", { name: "Increment with secondary route" })
    .click();
  await page
    .getByRole("button", { name: "Increment with secondary route" })
    .click();
  await page
    .getByRole("button", { name: "Increment with secondary route" })
    .click();
  await expect(page.locator("#secondary-count")).toHaveText("3");
});

test("uses scenarios for both hono routes", async ({
  browser,
  counterScenario,
}) => {
  counterScenario
    .service("counter")
    .method("incrementPrimary")
    .onCall(1)
    .returns(11);
  counterScenario
    .service("counter")
    .method("incrementPrimary")
    .onCall(3)
    .returns(33);
  counterScenario
    .service("counter")
    .method("incrementSecondary")
    .onCall(1)
    .returns(111);
  counterScenario
    .service("counter")
    .method("incrementSecondary")
    .onCall(3)
    .returns(333);

  await counterScenario.save();

  const context = await counterScenario.createContext(browser);

  try {
    const page = await context.newPage();

    await page.goto("/");

    await page
      .getByRole("button", { name: "Increment with primary route" })
      .click();
    await expect(page.locator("#primary-count")).toHaveText("11");

    await page
      .getByRole("button", { name: "Increment with primary route" })
      .click();
    await expect(page.locator("#primary-count")).toHaveText("1");

    await page
      .getByRole("button", { name: "Increment with primary route" })
      .click();
    await expect(page.locator("#primary-count")).toHaveText("33");

    await page
      .getByRole("button", { name: "Increment with secondary route" })
      .click();
    await expect(page.locator("#secondary-count")).toHaveText("111");

    await page
      .getByRole("button", { name: "Increment with secondary route" })
      .click();
    await expect(page.locator("#secondary-count")).toHaveText("1");

    await page
      .getByRole("button", { name: "Increment with secondary route" })
      .click();
    await expect(page.locator("#secondary-count")).toHaveText("333");
  } finally {
    await context.close();
  }
});
