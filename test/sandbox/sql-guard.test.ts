import { Predicate } from "effect";
import { describe, expect, it } from "vitest";
import { assertReadOnlySql, ReadOnlySqlError } from "../../src/sandbox/sql-guard";

describe("assertReadOnlySql", () => {
  it("allows plain SELECT statements", () => {
    expect(() => assertReadOnlySql("SELECT * FROM matches")).not.toThrow();
  });

  it("allows lowercase and whitespace-prefixed select", () => {
    expect(() => assertReadOnlySql("  \n select 1")).not.toThrow();
  });

  it("allows read-only CTEs", () => {
    expect(() =>
      assertReadOnlySql("WITH recent AS (SELECT * FROM matches) SELECT * FROM recent"),
    ).not.toThrow();
  });

  it("allows EXPLAIN of a read", () => {
    expect(() => assertReadOnlySql("EXPLAIN QUERY PLAN SELECT 1")).not.toThrow();
  });

  it("allows leading comments before a read", () => {
    expect(() => assertReadOnlySql("-- top scorers\nSELECT 1")).not.toThrow();
    expect(() => assertReadOnlySql("/* x */ SELECT 1")).not.toThrow();
  });

  it("is not confused by write keywords inside string literals", () => {
    expect(() =>
      assertReadOnlySql("SELECT * FROM sync_log WHERE message = 'delete failed'"),
    ).not.toThrow();
  });

  it("is not confused by column names containing write keywords", () => {
    expect(() => assertReadOnlySql("SELECT updated_at, created_at FROM matches")).not.toThrow();
  });

  it("rejects DELETE", () => {
    expect(() => assertReadOnlySql("DELETE FROM matches")).toThrow(ReadOnlySqlError);
  });

  it("rejects INSERT, UPDATE, DROP, PRAGMA, ATTACH", () => {
    for (const sql of [
      "INSERT INTO matches VALUES (1)",
      "UPDATE matches SET round = 'R1'",
      "DROP TABLE matches",
      "PRAGMA table_info(matches)",
      "ATTACH DATABASE 'x' AS x",
    ]) {
      expect(() => assertReadOnlySql(sql)).toThrow(ReadOnlySqlError);
    }
  });

  it("rejects writes hidden behind a CTE", () => {
    expect(() =>
      assertReadOnlySql("WITH x AS (SELECT 1) DELETE FROM matches WHERE 1 IN (SELECT * FROM x)"),
    ).toThrow(ReadOnlySqlError);
  });

  it("rejects writes hidden behind comments", () => {
    expect(() => assertReadOnlySql("/* SELECT */ DROP TABLE matches")).toThrow(ReadOnlySqlError);
  });

  it("rejects named variables", () => {
    for (const variable of ["$x", "@x", ":x", "#x"]) {
      expect(() => assertReadOnlySql(`SELECT ${variable}`)).toThrow(
        "Read-only access: bind values with ? placeholders, not named variables.",
      );
    }
  });

  it("allows named-variable characters inside string literals", () => {
    expect(() => assertReadOnlySql("SELECT '$ @ : #', kickoff_at FROM matches")).not.toThrow();
  });

  it("rejects transaction control", () => {
    expect(() => assertReadOnlySql("BEGIN")).toThrow(ReadOnlySqlError);
  });

  it("rejects ANALYZE", () => {
    expect(() => assertReadOnlySql("SELECT 1; ANALYZE")).toThrow(
      "Read-only access: ANALYZE statements are not permitted.",
    );
  });

  it("rejects more than one statement", () => {
    expect(() => assertReadOnlySql("SELECT 1; SELECT 2")).toThrow(ReadOnlySqlError);
  });

  it("allows a single trailing semicolon", () => {
    expect(() => assertReadOnlySql("SELECT 1;")).not.toThrow();
    expect(() => assertReadOnlySql("SELECT 1;   ")).not.toThrow();
  });

  it("allows semicolons inside string literals and comments", () => {
    expect(() => assertReadOnlySql("SELECT * FROM sync_log WHERE message = 'a; b'")).not.toThrow();
    expect(() => assertReadOnlySql("SELECT 1 /* a; b */ FROM matches")).not.toThrow();
    expect(() => assertReadOnlySql("SELECT 1 -- a; b\nFROM matches")).not.toThrow();
  });

  it("rejects empty and non-SQL input", () => {
    expect(() => assertReadOnlySql("")).toThrow(ReadOnlySqlError);
    expect(() => assertReadOnlySql("-- only a comment")).toThrow(ReadOnlySqlError);
  });

  it("throws a tagged Error carrying the guard message", () => {
    let caught: unknown;
    try {
      assertReadOnlySql("DROP TABLE matches");
    } catch (error) {
      caught = error;
    }
    expect(caught).toBeInstanceOf(Error);
    expect(Predicate.isTagged(caught, "ReadOnlySqlError")).toBe(true);
    expect(caught).toHaveProperty(
      "message",
      "Read-only access: statements must begin with SELECT, WITH, or EXPLAIN.",
    );
  });
});
