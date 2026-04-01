import { spawnSync } from "node:child_process";
import { describe, expect, it } from "vitest";

const REPO_ROOT = new URL(".", import.meta.url);

function lintSnippet(filePath: string, sourceText: string) {
  return lintSnippetWithArgs(filePath, [], sourceText);
}

function lintSnippetWithArgs(
  filePath: string,
  extraArgs: string[],
  sourceText: string,
) {
  return spawnSync(
    "pnpm",
    ["exec", "eslint", ...extraArgs, "--stdin", "--stdin-filename", filePath],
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
        "/**",
        " * Documents the shared demo.",
        " */",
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
        "/**",
        " * Describes the assertion regression.",
        " */",
        "export function demo(value: unknown) {",
        "  const text = value as string;",
        "",
        "  return text;",
        "}",
      ].join("\n") + "\n",
    );

    expect(result.status).toBe(1);
    expect(result.stdout + result.stderr).toContain(
      "@typescript-eslint/consistent-type-assertions",
    );
  });

  it("allows const assertions in ts files", () => {
    const result = lintSnippet(
      "sample.ts",
      [
        "/**",
        " * Describes the const assertion regression.",
        " */",
        "export function demo() {",
        "  const tuple = [1, 2] as const;",
        "",
        "  return tuple;",
        "}",
      ].join("\n") + "\n",
    );

    expect(result.status, result.stdout + result.stderr).toBe(0);
  });

  it("allows documented eslint disables when an assertion is unavoidable", () => {
    const result = lintSnippet(
      "sample.ts",
      [
        "/**",
        " * Describes the assertion-disable regression.",
        " */",
        "export function demo(value: unknown) {",
        "  // eslint-disable-next-line @typescript-eslint/consistent-type-assertions -- Third-party API narrowing is unavailable in this isolated lint regression.",
        "  const text = value as string;",
        "",
        "  return text;",
        "}",
      ].join("\n") + "\n",
    );

    expect(result.status, result.stdout + result.stderr).toBe(0);
  });

  it("can evaluate jsdoc plugin rules when explicitly enabled", () => {
    const result = lintSnippetWithArgs(
      "sample.ts",
      ["--rule", 'jsdoc/require-jsdoc:["error",{"publicOnly":true}]'],
      ["export function undocumentedDemo() {", "  return 1;", "}"].join("\n") +
        "\n",
    );

    expect(result.status).toBe(1);
    expect(result.stdout + result.stderr).toContain("Missing JSDoc comment");
  });

  it("rejects exported function declarations without jsdoc", () => {
    const result = lintSnippet(
      "packages/definitely-fine/src/index.ts",
      ["export function undocumentedDemo() {", "  return 1;", "}"].join("\n") +
        "\n",
    );

    expect(result.status).toBe(1);
    expect(result.stdout + result.stderr).toContain("Missing JSDoc comment");
  });

  it("rejects exported function declarations with empty jsdoc descriptions", () => {
    const result = lintSnippet(
      "packages/definitely-fine/src/index.ts",
      [
        "/**",
        " *",
        " */",
        "export function emptyDescriptionDemo() {",
        "  return 1;",
        "}",
      ].join("\n") + "\n",
    );

    expect(result.status).toBe(1);
    expect(result.stdout + result.stderr).toContain(
      "Missing JSDoc block description",
    );
  });

  it("allows exported function declarations with jsdoc descriptions", () => {
    const result = lintSnippet(
      "packages/definitely-fine/src/index.ts",
      [
        "/**",
        " * Describes the documented demo.",
        " * @public",
        " */",
        "export function documentedDemo() {",
        "  return 1;",
        "}",
      ].join("\n") + "\n",
    );

    expect(result.status, result.stdout + result.stderr).toBe(0);
  });

  it("rejects exported function declarations without a public or internal access tag", () => {
    const result = lintSnippet(
      "packages/definitely-fine/src/index.ts",
      [
        "/**",
        " * Describes the missing access-tag demo.",
        " */",
        "export function missingAccessTagDemo() {",
        "  return 1;",
        "}",
      ].join("\n") + "\n",
    );

    expect(result.status).toBe(1);
    expect(result.stdout + result.stderr).toContain(
      "Exported entrypoint API docs must include exactly one of @public or @internal",
    );
  });

  it("rejects exported function declarations with both public and internal access tags", () => {
    const result = lintSnippet(
      "packages/definitely-fine/src/index.ts",
      [
        "/**",
        " * Describes the conflicting access-tag demo.",
        " * @public",
        " * @internal",
        " */",
        "export function conflictingAccessTagDemo() {",
        "  return 1;",
        "}",
      ].join("\n") + "\n",
    );

    expect(result.status).toBe(1);
    expect(result.stdout + result.stderr).toContain(
      "Exported entrypoint API docs must include exactly one of @public or @internal",
    );
  });

  it("allows exported function declarations with exactly one internal access tag", () => {
    const result = lintSnippet(
      "packages/definitely-fine/src/index.ts",
      [
        "/**",
        " * Describes the internal access-tag demo.",
        " * @internal",
        " */",
        "export function internalAccessTagDemo() {",
        "  return 1;",
        "}",
      ].join("\n") + "\n",
    );

    expect(result.status, result.stdout + result.stderr).toBe(0);
  });

  it("rejects exported function declarations that document parameters with @param", () => {
    const result = lintSnippet(
      "packages/definitely-fine/src/index.ts",
      [
        "/**",
        " * Describes the banned param-tag demo.",
        " * @public",
        " * @param value Documents the input.",
        " */",
        "export function bannedParamTagDemo(value: string) {",
        "  return value;",
        "}",
      ].join("\n") + "\n",
    );

    expect(result.status).toBe(1);
    expect(result.stdout + result.stderr).toContain(
      "Exported entrypoint API docs must not use @param-style tags",
    );
  });

  it("allows exported function declarations that use approved tags", () => {
    const result = lintSnippet(
      "packages/definitely-fine/src/index.ts",
      [
        "/**",
        " * Describes the approved tag demo.",
        " * @public",
        " * @returns The original value.",
        " * @example",
        " * ```ts",
        ' * approvedTagsDemo("ok");',
        " * ```",
        " */",
        "export function approvedTagsDemo(value: string) {",
        "  return value;",
        "}",
      ].join("\n") + "\n",
    );

    expect(result.status, result.stdout + result.stderr).toBe(0);
  });

  it("rejects exported function declarations that use @param aliases", () => {
    const result = lintSnippet(
      "packages/definitely-fine/src/index.ts",
      [
        "/**",
        " * Describes the alias-resistant param-tag demo.",
        " * @internal",
        " * @arg value Documents the input through an alias.",
        " */",
        "export function aliasedParamTagDemo(value: string) {",
        "  return value;",
        "}",
      ].join("\n") + "\n",
    );

    expect(result.status).toBe(1);
    expect(result.stdout + result.stderr).toContain(
      "Exported entrypoint API docs must not use @param-style tags",
    );
  });

  it("allows undocumented exported helpers outside public package entrypoints", () => {
    const result = lintSnippet(
      "packages/definitely-fine/src/runtime-loader.ts",
      ["export function undocumentedHelper() {", "  return 1;", "}"].join(
        "\n",
      ) + "\n",
    );

    expect(result.status, result.stdout + result.stderr).toBe(0);
  });
});
