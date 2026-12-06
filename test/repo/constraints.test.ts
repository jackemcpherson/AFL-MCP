import { spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { Schema } from "effect";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

const ROOT = resolve(import.meta.dirname, "../..");

const PackageJsonSchema = Schema.Struct({
  dependencies: Schema.optional(Schema.Record(Schema.String, Schema.String)),
  devDependencies: Schema.optional(Schema.Record(Schema.String, Schema.String)),
  overrides: Schema.optional(Schema.Record(Schema.String, Schema.String)),
});

const OxlintOutputSchema = Schema.Struct({
  diagnostics: Schema.Array(
    Schema.Struct({
      code: Schema.String,
    }),
  ),
});

function readPackageJson(): typeof PackageJsonSchema.Type {
  return Schema.decodeUnknownSync(PackageJsonSchema)(
    JSON.parse(readFileSync(join(ROOT, "package.json"), "utf8")),
  );
}

describe("repository toolchain and ADR constraints", () => {
  /**
   * vite-plus 1.x bundles Vitest 5, while @cloudflare/vitest-pool-workers 0.23
   * requires Vitest ^4.1. Overriding only `vitest` lets vite-plus hoist
   * `@vitest/utils` 5, breaking the Workers pool at boot.
   *
   * Upgrade trigger: once @cloudflare/vitest-pool-workers supports Vitest 5,
   * remove the `vitest` / `@vitest/*` overrides and `vitest` devDependency,
   * add `@effect/vitest`, and remove this pin test.
   */
  it("keeps vitest and every @vitest/* override pinned to one 4.1.x version", () => {
    const pkg = readPackageJson();
    const vitestVersion = pkg.devDependencies?.["vitest"];
    const overrides = pkg.overrides ?? {};
    const requiredOverrides = [
      "vitest",
      "@vitest/expect",
      "@vitest/mocker",
      "@vitest/pretty-format",
      "@vitest/runner",
      "@vitest/snapshot",
      "@vitest/spy",
      "@vitest/utils",
    ];

    expect(vitestVersion).toBeDefined();
    for (const name of requiredOverrides) {
      expect(
        overrides[name],
        `package.json overrides["${name}"] must match devDependencies.vitest (${vitestVersion})`,
      ).toBe(vitestVersion);
    }
  });

  it("enforces minimal-Worker and hand-rolled-MCP deferred-framework boundaries", () => {
    const pkg = readPackageJson();
    const installed = new Set([
      ...Object.keys(pkg.dependencies ?? {}),
      ...Object.keys(pkg.devDependencies ?? {}),
    ]);
    const deferredPackages: ReadonlyArray<readonly [string, string]> = [
      ["hono", "Keep hand-rolled routing in src/index.ts until exceeding ~20 routes."],
      ["drizzle-orm", "Keep raw parameterised SQL and column manifests in src/sync/columns.ts."],
      [
        "@modelcontextprotocol/server",
        "Keep hand-rolled MCP protocol until clients request 2026-07-28 or a second transport feature is needed.",
      ],
      [
        "@modelcontextprotocol/sdk",
        "Keep hand-rolled MCP protocol until clients request 2026-07-28 or a second transport feature is needed.",
      ],
      ["zod", "Use effect/Schema for boundary decoding instead of re-introducing Zod."],
      ["agents", "Stateless two-tool Worker does not need Durable Object session state."],
    ];

    for (const [name, rationale] of deferredPackages) {
      expect(installed.has(name), `Package "${name}" is deferred: ${rationale}`).toBe(false);
    }
  });

  it("tracks hand-rolled routing threshold (<= 20 routes in src/index.ts)", () => {
    const source = readFileSync(join(ROOT, "src/index.ts"), "utf8");
    const routes = new Set<string>();
    for (const match of source.matchAll(/path === "([^"]+)"/g)) {
      const route = match[1];
      if (route !== undefined) routes.add(route);
    }
    expect(routes.size).toBeGreaterThan(0);
    expect(
      routes.size,
      `src/index.ts now has ${routes.size} routes; revisit hand-rolled routing before exceeding 20 routes.`,
    ).toBeLessThanOrEqual(20);
  });
});

describe("afl-mcp Oxlint plugin rules", () => {
  let tempDir: string;
  let configPath: string;

  beforeAll(() => {
    tempDir = mkdtempSync(join(tmpdir(), "afl-mcp-lint-"));
    configPath = join(tempDir, "oxlint.json");
    writeFileSync(
      configPath,
      JSON.stringify({
        jsPlugins: [join(ROOT, "tools/oxlint/afl-mcp/index.ts")],
        rules: {
          "afl-mcp/consistent-id-casing": "error",
          "afl-mcp/no-direct-lease-or-marker-sql": "error",
          "afl-mcp/no-direct-operation-primitives": "error",
          "afl-mcp/no-enum": "error",
          "afl-mcp/no-fake-d1-in-tests": "error",
          "afl-mcp/no-non-web-runtime-apis": "error",
          "afl-mcp/no-round-name-filter-sql": "error",
          "afl-mcp/use-match-state-predicates": "error",
          "afl-mcp/use-test-support-alias": "error",
        },
      }),
    );
  });

  afterAll(() => {
    rmSync(tempDir, { recursive: true, force: true });
  });

  function lintCodes(filename: string, code: string): string[] {
    const filePath = join(tempDir, filename);
    writeFileSync(filePath, code);
    const result = spawnSync(
      join(ROOT, "node_modules/.bin/vp"),
      ["lint", "-c", configPath, "--format", "json", filePath],
      { cwd: ROOT, encoding: "utf8" },
    );
    const parsed = Schema.decodeUnknownSync(OxlintOutputSchema)(JSON.parse(result.stdout));
    return parsed.diagnostics
      .map((diagnostic) => diagnostic.code)
      .filter((code) => code.startsWith("afl-mcp("));
  }

  it("rejects TypeScript enum declarations", () => {
    expect(lintCodes("enum.ts", "export enum Kind { A = 'a' }\n")).toContain("afl-mcp(no-enum)");
    expect(lintCodes("union.ts", "export type Kind = 'a' | 'b';\n")).toEqual([]);
  });

  it("rejects direct imports of lease and public write-marker primitives", () => {
    expect(
      lintCodes("lease-bad.ts", 'import { acquireOperationLease } from "../sync/lease";\n'),
    ).toContain("afl-mcp(no-direct-operation-primitives)");
    expect(
      lintCodes("marker-bad.ts", 'import { beginPublicInputWrite } from "../db/public-inputs";\n'),
    ).toContain("afl-mcp(no-direct-operation-primitives)");
    expect(
      lintCodes("lease-ok.ts", 'import { LEASE_TTL_MINUTES } from "../sync/lease";\n'),
    ).toEqual([]);
  });

  it("rejects raw match status SQL and home_points nullability checks", () => {
    expect(
      lintCodes(
        "status-bad.ts",
        "export const sql = \"SELECT * FROM matches WHERE status = 'Complete'\";\n",
      ),
    ).toContain("afl-mcp(use-match-state-predicates)");
    expect(
      lintCodes(
        "score-bad.ts",
        'export const sql = "SELECT * FROM matches WHERE home_points IS NOT NULL";\n',
      ),
    ).toContain("afl-mcp(use-match-state-predicates)");
    expect(
      lintCodes(
        "repair-ok.ts",
        "export const sql = \"UPDATE weather_repair_operations SET status = 'complete'\";\n",
      ),
    ).toEqual([]);
  });

  it("rejects hardcoded round-name and round_number SQL filters", () => {
    expect(
      lintCodes(
        "round-name-bad.ts",
        "export const sql = \"SELECT * FROM matches WHERE m.round = 'Round 1'\";\n",
      ),
    ).toContain("afl-mcp(no-round-name-filter-sql)");
    expect(
      lintCodes(
        "round-num-bad.ts",
        'export const sql = "SELECT * FROM matches WHERE m.round_number = 0";\n',
      ),
    ).toContain("afl-mcp(no-round-name-filter-sql)");
    expect(
      lintCodes(
        "round-type-ok.ts",
        "export const sql = \"SELECT * FROM matches WHERE m.round_type = 'Finals'\";\n",
      ),
    ).toEqual([]);
  });

  it("rejects Bun and Node runtime APIs", () => {
    expect(lintCodes("node-bad.ts", 'import fs from "node:fs";\nexport const x = fs;\n')).toContain(
      "afl-mcp(no-non-web-runtime-apis)",
    );
    expect(lintCodes("bun-bad.ts", "export const v = Bun.version;\n")).toContain(
      "afl-mcp(no-non-web-runtime-apis)",
    );
    expect(lintCodes("web-ok.ts", "export const u = new URL('https://example.com');\n")).toEqual(
      [],
    );
  });

  it("enforces Id casing over ID while permitting UUID", () => {
    expect(lintCodes("id-bad.ts", "export const matchID = 1;\n")).toContain(
      "afl-mcp(consistent-id-casing)",
    );
    expect(
      lintCodes("id-ok.ts", "export const matchId = 1;\nexport const requestUUID = 'a';\n"),
    ).toEqual([]);
  });

  it("requires #test/* alias for test support imports", () => {
    expect(
      lintCodes("support-bad.ts", 'import { makeMatch } from "../support/factories";\n'),
    ).toContain("afl-mcp(use-test-support-alias)");
    expect(lintCodes("support-ok.ts", 'import { makeMatch } from "#test/factories";\n')).toEqual(
      [],
    );
  });

  it("rejects direct SQL mutations of sync_lease or public_input_revision", () => {
    expect(
      lintCodes(
        "marker-sql-bad.ts",
        'export const sql = "UPDATE public_input_revision SET in_progress = 0 WHERE id = 1";\n',
      ),
    ).toContain("afl-mcp(no-direct-lease-or-marker-sql)");
    expect(
      lintCodes(
        "lease-sql-bad.ts",
        'export const sql = "UPDATE sync_lease SET holder = NULL WHERE id = 1";\n',
      ),
    ).toContain("afl-mcp(no-direct-lease-or-marker-sql)");
    expect(
      lintCodes(
        "marker-read-ok.ts",
        'export const sql = "SELECT revision, in_progress FROM public_input_revision WHERE id = 1";\n',
      ),
    ).toEqual([]);
  });

  it("rejects ad-hoc as D1Database fake stubs in tests", () => {
    expect(lintCodes("fake-d1-bad.ts", "export const db = {} as D1Database;\n")).toContain(
      "afl-mcp(no-fake-d1-in-tests)",
    );
    expect(
      lintCodes(
        "fake-d1-ok.ts",
        'import { scriptedD1 } from "#test/fixtures";\nexport const x = scriptedD1;\n',
      ),
    ).toEqual([]);
  });
});
