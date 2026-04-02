import { expect, test as baseTest } from "@playwright/test";
import { DEFINITELY_FINE_SCENARIO_HEADER } from "@definitely-fine/nextjs";
import {
  createScenario,
  type PlaywrightScenario,
} from "@definitely-fine/playwright";

import { demoScenarioDirectory, type DemoContract } from "../lib/demo-runtime";

const test = baseTest.extend<{
  counterScenario: PlaywrightScenario<DemoContract>;
}>({
  counterScenario: async (_fixtures, use) => {
    const scenario = createScenario<DemoContract>({
      directory: demoScenarioDirectory,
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

  await page.getByRole("button", { name: "Increment with API route" }).click();
  await page.getByRole("button", { name: "Increment with API route" }).click();
  await page.getByRole("button", { name: "Increment with API route" }).click();
  await expect(page.locator("#api-count")).toHaveText("3");

  await page
    .getByRole("button", { name: "Increment with server action" })
    .click();
  await page
    .getByRole("button", { name: "Increment with server action" })
    .click();
  await page
    .getByRole("button", { name: "Increment with server action" })
    .click();
  await expect(page.locator("#action-count")).toHaveText("3");
});

test("uses scenarios for both API routes and server actions", async ({
  browser,
  counterScenario,
}) => {
  counterScenario
    .service("counter")
    .method("incrementApi")
    .onCall(1)
    .returns(11);
  counterScenario
    .service("counter")
    .method("incrementApi")
    .onCall(3)
    .returns(33);
  counterScenario
    .service("counter")
    .method("incrementAction")
    .onCall(1)
    .returns(111);
  counterScenario
    .service("counter")
    .method("incrementAction")
    .onCall(3)
    .returns(333);

  await counterScenario.save();

  const context = await counterScenario.createContext(browser);

  try {
    const page = await context.newPage();

    await page.goto("/");

    await page
      .getByRole("button", { name: "Increment with API route" })
      .click();
    await expect(page.locator("#api-count")).toHaveText("11");

    await page
      .getByRole("button", { name: "Increment with API route" })
      .click();
    await expect(page.locator("#api-count")).toHaveText("1");

    await page
      .getByRole("button", { name: "Increment with API route" })
      .click();
    await expect(page.locator("#api-count")).toHaveText("33");

    await page
      .getByRole("button", { name: "Increment with server action" })
      .click();
    await expect(page.locator("#action-count")).toHaveText("111");

    await page
      .getByRole("button", { name: "Increment with server action" })
      .click();
    await expect(page.locator("#action-count")).toHaveText("1");

    await page
      .getByRole("button", { name: "Increment with server action" })
      .click();
    await expect(page.locator("#action-count")).toHaveText("333");
  } finally {
    await context.close();
  }
});
