import { env } from "cloudflare:test";
import { expect, it } from "vitest";
import { testCache } from "#test/fixtures";
import { CoverageObservationError } from "../../../src/mcp/errors";
import { observeCoverage } from "../../../src/mcp/tools/coverage";
import { ensureCompetition, ensureSeason } from "../../../src/sync/upserts";

it("distinguishes an empty stored season from uncaptured and captured provider inventories", async () => {
  const competition = await ensureCompetition(env, "AFLW");
  const season = await ensureSeason(env, competition, "2022-S6");
  const empty = await observeCoverage(env, "AFLW", "2022-S6");
  expect(empty.inventory).toMatchObject({
    provider_matches: null,
    stored_matches: 0,
    participant_rows: 0,
  });
  await env.DB.prepare(
    "INSERT INTO season_provider_inventory(season_id,provider,observed_at,matches_json) VALUES(?1,'afl-api',?2,?3)",
  )
    .bind(
      season,
      "2026-10-04T00:00:00Z",
      JSON.stringify(Array.from({ length: 75 }, (_, id) => ({ id }))),
    )
    .run();
  // Use an explicit uncached reader to compare the same scope with direct SQL.
  const noCache = testCache({ match: async () => undefined, put: async () => {} });
  const observed = await observeCoverage(env, "AFLW", "2022-S6", noCache);
  const stored = await env.DB.prepare("SELECT count(*) AS n FROM matches WHERE season_id=?1")
    .bind(season)
    .first("n");
  expect(observed.inventory).toMatchObject({
    provider_matches: 75,
    stored_matches: stored,
    eligible_completed_matches: 0,
  });
  await expect(observeCoverage(env, "AFLW", 2022, noCache)).rejects.toThrow("Ambiguous");
});

it("rejects a coverage observation during an abandoned public input write", async () => {
  const competition = await ensureCompetition(env, "VFL");
  await ensureSeason(env, competition, 2026);
  await env.DB.prepare(
    "UPDATE public_input_revision SET in_progress=1,write_started_at='2000-01-01'",
  ).run();
  await expect(observeCoverage(env, "VFL", 2026)).rejects.toBeInstanceOf(CoverageObservationError);
  await expect(observeCoverage(env, "VFL", 2026)).rejects.toThrow("data update is in progress");
});

it("counts AFLM coaching assignments across played matches only", async () => {
  const competition = await ensureCompetition(env, "AFLM");
  const season = await ensureSeason(env, competition, 2026);
  await env.DB.batch([
    env.DB.prepare(
      "INSERT INTO teams(id,name,competition_id) VALUES (501,'Carlton',?1),(502,'Richmond',?1)",
    ).bind(competition),
    env.DB.prepare(
      "INSERT INTO coaches(id,display_name,created_at) VALUES ('coach-a','Coach A','2026-04-01T00:00:00Z'),('coach-b','Coach B','2026-04-01T00:00:00Z')",
    ),
    env.DB.prepare(
      `INSERT INTO coach_observations(id,provider,external_coach_id,external_match_id,coach_id,season,source_url,retrieved_at,display_name,raw_team)
       VALUES (701,'afl-tables','c1','m1','coach-a',2026,'https://afl.test/c1','2026-04-01T00:00:00Z','Coach A','Carlton'),
              (702,'afl-tables','c2','m1','coach-b',2026,'https://afl.test/c2','2026-04-01T00:00:00Z','Coach B','Richmond'),
              (703,'afl-tables','c1','m2','coach-a',2026,'https://afl.test/c1','2026-04-08T00:00:00Z','Coach A','Carlton')`,
    ),
    env.DB.prepare(
      `INSERT INTO matches(id,season_id,round,round_number,date,home_team_id,away_team_id,status)
       VALUES (801,?1,'Round 1',1,'2026-03-19',501,502,'Complete'),
              (802,?1,'Round 2',2,'2026-03-26',502,501,'Complete'),
              (803,?1,'Round 3',3,'2026-04-02',501,502,'Complete'),
              (804,?1,'Round 4',4,'2026-04-09',502,501,'Cancelled')`,
    ).bind(season),
    env.DB.prepare(
      `INSERT INTO match_coaches(match_id,team_id,coach_id,observation_id,updated_at)
       VALUES (801,501,'coach-a',701,'2026-04-01T00:00:00Z'),
              (801,502,'coach-b',702,'2026-04-01T00:00:00Z'),
              (802,501,'coach-a',703,'2026-04-08T00:00:00Z')`,
    ),
  ]);
  const noCache = testCache({ match: async () => undefined, put: async () => {} });
  const observed = await observeCoverage(env, "AFLM", 2026, noCache);
  expect(observed.coaches).toMatchObject({
    applicable: true,
    expected_assignments: 6,
    observed_assignments: 3,
    matches_with_both_coaches: 1,
  });
});
