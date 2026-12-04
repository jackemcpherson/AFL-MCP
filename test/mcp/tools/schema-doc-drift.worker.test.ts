import { env } from "cloudflare:test";
import { describe, expect, it } from "vitest";
import { ANALYTICS_COLUMNS } from "../../../src/mcp/tools/coverage";
import { getSchemaInfo } from "../../../src/mcp/tools/schema";

/**
 * DOC-01: the `schema` tool's prose is maintained by hand and previously
 * drifted from the real database. This test compares it against the live
 * migrated D1 schema, so any new table or column that isn't documented
 * fails CI.
 */

/** Operational tables not part of the documented analytics surface. */
const INTERNAL_TABLES = new Set([
  "identity_repair_operations",
  "pav_rebuild_queue",
  "weather_refresh_state",
  "weather_repair_operations",
  "match_stats_refresh",
  "stats_refresh_operations",
  "stats_refresh_operation_matches",
  "season_provider_inventory",
  "d1_migrations",
  "sync_lease",
  "sync_log",
  "coach_backfill_progress",
  "_cf_KV",
  "tipper_runs",
  "tipper_predictions",
  "tipper_game_ids",
  "tipper_reports",
  "tipper_status",
  "coach_import_diagnostics",
  "coach_import_pages",
]);

describe("schema tool vs live D1 schema", () => {
  it("documents every analytics table and column", async () => {
    const doc = JSON.stringify(await getSchemaInfo());

    const tables = await env.DB.prepare(
      "SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%' AND name NOT LIKE '\\_cf\\_%' ESCAPE '\\'",
    ).all<{ name: string }>();

    const analyticsTables = tables.results
      .map((t) => t.name)
      .filter((name) => !INTERNAL_TABLES.has(name));
    expect(analyticsTables.length).toBeGreaterThan(0);

    for (const table of analyticsTables) {
      expect(doc, `schema tool is missing table ${table}`).toContain(table);
      const columns = await env.DB.prepare(`PRAGMA table_info(${table})`).all<{
        name: string;
      }>();
      for (const column of columns.results) {
        expect(doc, `schema tool is missing ${table}.${column.name}`).toContain(column.name);
      }
    }
  });

  it("documents no internal table", async () => {
    const documented = Object.keys((await getSchemaInfo()).database.tables);
    expect(documented.filter((name) => INTERNAL_TABLES.has(name))).toEqual([]);
  });

  it("covers every live analytics table with a default and only real columns as exceptions", async () => {
    const schema = await getSchemaInfo();
    const contract = schema.database.coverage_contract.by_competition;
    const tables = await env.DB.prepare(
      "SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%' AND name NOT LIKE '\\_cf\\_%' ESCAPE '\\'",
    ).all<{ name: string }>();

    for (const table of tables.results
      .map((row) => row.name)
      .filter((name) => !INTERNAL_TABLES.has(name))) {
      const columns = await env.DB.prepare(`PRAGMA table_info(${table})`).all<{
        name: string;
      }>();
      const liveColumns = new Set(columns.results.map((c) => c.name));
      for (const competition of ["AFLM", "AFLW", "VFL", "VFLW"] as const) {
        // v2 contract: a table default covers every column; exceptions
        // must name real columns so stale entries fail CI.
        const tableContract = contract[competition]?.[table];
        expect(
          tableContract?.expected,
          `coverage contract is missing a ${competition}.${table} default`,
        ).toBeDefined();
        expect(tableContract?.range, `${competition}.${table} default has no range`).toBeDefined();
        for (const exception of Object.keys(tableContract?.columns ?? {})) {
          expect(
            liveColumns.has(exception),
            `coverage exception ${competition}.${table}.${exception} names a column not in the live schema`,
          ).toBe(true);
        }
      }
    }
  });

  it("keeps ANALYTICS_COLUMNS aligned with every live analytics table and column", async () => {
    const tables = await env.DB.prepare(
      "SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%' AND name NOT LIKE '\\_cf\\_%' ESCAPE '\\'",
    ).all<{ name: string }>();
    const analyticsTables = tables.results
      .map((row) => row.name)
      .filter((name) => !INTERNAL_TABLES.has(name));

    expect(Object.keys(ANALYTICS_COLUMNS).sort()).toEqual([...analyticsTables].sort());
    for (const [table, declared] of Object.entries(ANALYTICS_COLUMNS)) {
      const columns = await env.DB.prepare(`PRAGMA table_info(${table})`).all<{ name: string }>();
      expect([...declared].sort(), `ANALYTICS_COLUMNS.${table} drifted from live schema`).toEqual(
        columns.results.map((c) => c.name).sort(),
      );
    }
  });
});
