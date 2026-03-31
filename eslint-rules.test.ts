import { spawnSync } from "node:child_process";
import { describe, expect, it } from "vitest";

const REPO_ROOT = new URL(".", import.meta.url);

function lintSnippet(filePath: string, sourceText: string) {
  return spawnSync(
    "pnpm",
    ["exec", "eslint", "--stdin", "--stdin-filename", filePath],
    {
      cwd: REPO_ROOT,
      encoding: "utf8",
      input: sourceText,
    },
  );
}

describe("eslint config", () => {
  it("allows _-prefixed unused bindings in js and ts files", () => {
    const sourceText =
      [
        "export function demo(_unused, used) {",
        "  const _local = 1;",
        "",
        "  return used;",
        "}",
      ].join("\n") + "\n";

    const jsResult = lintSnippet("sample.js", sourceText);
    const tsResult = lintSnippet("sample.ts", sourceText);

    expect(jsResult.status, jsResult.stdout + jsResult.stderr).toBe(0);
    expect(tsResult.status, tsResult.stdout + tsResult.stderr).toBe(0);
  });

  it("rejects void underscore statements", () => {
    const result = lintSnippet(
      "sample.js",
      [
        "export function demo(_unused) {",
        "  void _unused;",
        "",
        "  return 1;",
        "}",
      ].join("\n") + "\n",
    );

    expect(result.status).toBe(1);
    expect(result.stdout + result.stderr).toContain(
      "Do not use `void _unused;`.",
    );
  });

  it("rejects bare as-type assertions in ts files", () => {
    const result = lintSnippet(
      "sample.ts",
      [
        "export function demo(value: unknown) {",
        "  const text = value as string;",
        "",
        "  return text;",
        "}",
      ].join("\n") + "\n",
    );

    expect(result.status).toBe(1);
    expect(result.stdout + result.stderr).toContain(
      "Do not use `as SomeType` assertions.",
    );
  });

  it("allows documented eslint disables when an as assertion is unavoidable", () => {
    const result = lintSnippet(
      "sample.ts",
      [
        "export function demo(value: unknown) {",
        "  // eslint-disable-next-line no-restricted-syntax -- Third-party API narrowing is unavailable in this isolated lint regression.",
        "  const text = value as string;",
        "",
        "  return text;",
        "}",
      ].join("\n") + "\n",
    );

    expect(result.status, result.stdout + result.stderr).toBe(0);
  });
});
