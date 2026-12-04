import { describe, expect, it } from "vitest";
import {
  type BrownlowMatchRecord,
  type BrownlowPlayerRecord,
  resolveBrownlowSeason,
} from "../../src/admin/brownlow";
import { makePlayerStats } from "#test/factories";

const regularMatch: BrownlowMatchRecord = {
  matchId: 10,
  date: "2026-03-19",
  roundType: "Regular",
  homeTeamId: 1,
  homeTeam: "GWS Giants",
  awayTeamId: 2,
  awayTeam: "Richmond",
};

function player(
  playerId: number,
  givenName: string,
  surname: string,
  overrides: Partial<BrownlowPlayerRecord> = {},
): BrownlowPlayerRecord {
  return { matchId: 10, teamId: 1, playerId, givenName, surname, ...overrides };
}

function vote(
  votes: number,
  givenName: string,
  surname: string,
  overrides: Parameters<typeof makePlayerStats>[0] = {},
) {
  return makePlayerStats({
    matchId: "AT_20260319",
    team: "GWS",
    givenName,
    surname,
    brownlowVotes: votes,
    source: "afl-tables",
    ...overrides,
  });
}

describe("resolveBrownlowSeason", () => {
  it("resolves exact, normalized, prefix/stem, and unique season names without round keys", () => {
    const players = [
      player(1, "Patrick", "Exact"),
      player(2, "alice", "Oneil"),
      player(3, "Alex", "Prefix"),
      player(4, "Season", "Fallback", { matchId: 99 }),
    ];
    const result = resolveBrownlowSeason(
      2026,
      [
        vote(3, "Patrick", "Exact"),
        vote(1, "Alice", "O'Neil"),
        vote(1, "Alexander", "Prefix"),
        vote(1, "Season", "Fallback"),
      ],
      0,
      [regularMatch],
      players,
    );

    expect(result.summary.resolution).toEqual({
      exact: 1,
      normalized: 1,
      surname: 1,
      seasonFallback: 1,
      unresolvedMatch: 0,
      unresolvedPlayer: 0,
      ambiguous: 0,
    });
    expect(result.summary.regularMatchTotals).toEqual({ zero: 0, six: 1, other: 0 });
    expect(result.summary.eligible).toBe(true);
    expect(result.writes.map(({ playerId }) => playerId)).toEqual([1, 2, 3, 4]);
  });

  it("never chooses among ambiguous names", () => {
    const result = resolveBrownlowSeason(
      2026,
      [vote(3, "Alex", "Smith")],
      0,
      [regularMatch],
      [player(1, "Alexander", "Smith"), player(2, "Alexandra", "Smith")],
    );
    expect(result.summary.resolution.ambiguous).toBe(1);
    expect(result.summary.eligible).toBe(false);
    expect(result.writes).toEqual([]);
  });

  it("never overwrites or chooses among duplicate match keys", () => {
    const duplicate = { ...regularMatch, matchId: 11, awayTeamId: 3, awayTeam: "Collingwood" };
    const result = resolveBrownlowSeason(
      2026,
      [vote(3, "Patrick", "Exact")],
      0,
      [regularMatch, duplicate],
      [player(1, "Patrick", "Exact")],
    );
    expect(result.summary.resolution.ambiguous).toBe(1);
    expect(result.summary.resolution.unresolvedMatch).toBe(0);
    expect(result.summary.eligible).toBe(false);
    expect(result.writes).toEqual([]);
  });

  it("counts missing matches and unresolved players without guessing", () => {
    const result = resolveBrownlowSeason(
      2026,
      [vote(3, "No", "Match", { matchId: "AT_20260320" }), vote(3, "No", "Player")],
      0,
      [regularMatch],
      [],
    );
    expect(result.summary.resolution.unresolvedMatch).toBe(1);
    expect(result.summary.resolution.unresolvedPlayer).toBe(1);
    expect(result.summary.eligible).toBe(false);
  });

  it("blocks partial envelopes and non-six regular totals", () => {
    const result = resolveBrownlowSeason(
      2026,
      [vote(3, "Patrick", "Exact")],
      1,
      [regularMatch],
      [player(1, "Patrick", "Exact")],
    );
    expect(result.summary.failedMatchCount).toBe(1);
    expect(result.summary.regularMatchTotals.other).toBe(1);
    expect(result.summary.eligible).toBe(false);
  });

  it("rejects positive finals votes", () => {
    const final = { ...regularMatch, roundType: "Finals" };
    const result = resolveBrownlowSeason(
      2026,
      [vote(3, "Patrick", "Exact")],
      0,
      [final],
      [player(1, "Patrick", "Exact")],
    );
    expect(result.summary.positiveVoteRows).toBe(1);
    expect(result.summary.eligible).toBe(false);
    expect(result.writes).toEqual([]);
  });

  it("ignores cancelled regular-season matches when checking six-vote totals", () => {
    const cancelled: BrownlowMatchRecord = {
      matchId: 11,
      date: "2015-07-05",
      roundType: "Regular",
      status: "Cancelled",
      homeTeamId: 3,
      homeTeam: "Adelaide",
      awayTeamId: 4,
      awayTeam: "Geelong",
    };
    const result = resolveBrownlowSeason(
      2015,
      [
        vote(3, "Patrick", "One", { matchId: "AT_20150319" }),
        vote(2, "Patrick", "Two", { matchId: "AT_20150319" }),
        vote(1, "Patrick", "Three", { matchId: "AT_20150319" }),
      ],
      0,
      [{ ...regularMatch, date: "2015-03-19" }, cancelled],
      [player(1, "Patrick", "One"), player(2, "Patrick", "Two"), player(3, "Patrick", "Three")],
    );
    expect(result.summary.regularMatchTotals).toEqual({ zero: 0, six: 1, other: 0 });
    expect(result.summary.eligible).toBe(true);
    expect(result.writes).toHaveLength(3);
  });

  it("rejects positive votes attributed to a cancelled regular-season match", () => {
    const cancelled = { ...regularMatch, status: "Cancelled" };
    const result = resolveBrownlowSeason(
      2015,
      [vote(6, "Patrick", "Exact")],
      0,
      [cancelled],
      [player(1, "Patrick", "Exact")],
    );
    expect(result.summary.eligible).toBe(false);
    expect(result.writes).toEqual([]);
  });

  it("resolves pre-1997 Brisbane Bears matches via season-aware team normalisation", () => {
    const bearsMatch: BrownlowMatchRecord = {
      matchId: 20,
      date: "1996-04-06",
      roundType: "Regular",
      status: "Complete",
      homeTeamId: 7,
      homeTeam: "Brisbane Bears",
      awayTeamId: 2,
      awayTeam: "Richmond",
    };
    const result = resolveBrownlowSeason(
      1996,
      [
        vote(3, "Michael", "Voss", { matchId: "AT_19960406", team: "Brisbane" }),
        vote(2, "Marcus", "Ashcroft", { matchId: "AT_19960406", team: "Brisbane Lions" }),
        vote(1, "Shaun", "Hart", { matchId: "AT_19960406", team: "Brisbane Bears" }),
      ],
      0,
      [bearsMatch],
      [
        player(11, "Michael", "Voss", { matchId: 20, teamId: 7 }),
        player(12, "Marcus", "Ashcroft", { matchId: 20, teamId: 7 }),
        player(13, "Shaun", "Hart", { matchId: 20, teamId: 7 }),
      ],
    );
    expect(result.summary.eligible).toBe(true);
    expect(result.writes.map(({ playerId }) => playerId)).toEqual([11, 12, 13]);
  });

  it("treats a wholly zero-vote season as unpublished", () => {
    const result = resolveBrownlowSeason(
      2026,
      [vote(0, "Patrick", "Exact")],
      0,
      [regularMatch],
      [player(1, "Patrick", "Exact")],
    );
    expect(result.summary.notPublished).toBe(true);
    expect(result.summary.eligible).toBe(false);
    expect(result.summary.positiveVoteRows).toBe(0);
    expect(result.writes).toEqual([]);
  });
});
