import { readdir } from "node:fs/promises";

import { describe, expect, it } from "vitest";

async function listReviewArtifacts(): Promise<string[]> {
  const testDirectory = new URL("./", import.meta.url);
  const entries = await readdir(testDirectory, { withFileTypes: true });

  return entries
    .filter((entry) => entry.isFile() && entry.name.endsWith("-review.test.ts"))
    .map((entry) => entry.name)
    .sort();
}

describe("test hygiene", () => {
  it("keeps review artifacts out of the package test glob", async () => {
    await expect(listReviewArtifacts()).resolves.toEqual([]);
  });
});
