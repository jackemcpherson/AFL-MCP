# Changelog

This file records all notable project changes.

The project follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/) and
[Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [6.1.2] - 2026-12-29

This patch release closes a gap in the read-only check behind the `code` tool.
Update any copy you run yourself.

### Security in 6.1.2

- The SQL guard refuses variables named with `$`, `@`, `:` or `#`. The guard
  and SQLite read those names differently, so a statement that writes could pass
  as one that reads. Bind values with `?`, the only form the tool documents.
  Existing queries that use `?` behave as before.

### Changed in 6.1.2

- A pull request runs the checks once instead of twice. The deploy still runs
  them on `main` before it applies anything.
- The CI workflow drops a bundle upload that nothing used.
- Updated Effect to 4.2.1 and refreshed the development tools.

## [6.1.1] - 2026-12-06

This patch release enforces repository invariants with custom `oxlint` rules and
constraint tests, trims redundant agent documentation, and ships the Alchemy v2
GitOps deployment workflow.

### Added in 6.1.1

- Custom `oxlint` plugin (`tools/oxlint/afl-mcp/`) with nine repository rules.
  It bans TypeScript enums, direct lease or marker access, raw match-status
  SQL, and hardcoded round filters. It also bans non-Web APIs in `src/`, `ID`
  casing, relative support imports, and ad-hoc `as D1Database` test fakes.
- Repository constraint tests (`test/repo/constraints.test.ts`) verifying the
  Vitest 4.1 override lockstep pin, deferred-framework boundaries, the 20-route
  threshold in `src/index.ts`, and every custom `oxlint` rule.
- Exported `SeasonSelectorFieldSchema` type alias in `src/lib/schemas.ts` for
  `isolatedDeclarations` reuse across admin request schemas.

### Changed in 6.1.1

- Migrated production deployment to Alchemy v2 GitOps (`alchemy.run.ts` and
  `.github/workflows/gitops.yml`), granted `contents: read` on the `ci` caller
  job so GitOps runs cleanly, and updated `README.md` to match.
- Reduced `AGENTS.md` to minimal commands and operational reminders. A blinded
  ablation evaluation confirmed that executable lints and tests replace the
  removed prose with no quality loss.
- Updated Bun to 1.4.5 and refreshed lock file dependencies.

### Removed in 6.1.1

- Removed redundant and stale Markdown files under `docs/` and `archive/docs/`
  whose live rules now sit in `oxlint` rules, `test/repo/constraints.test.ts`,
  or the `schema` MCP tool.

## [6.1.0] - 2026-12-04

This release bumps `fitzroy` to 7.1.0 and aligns admin sync and backfill routes
with the v6 lease contract. It also fixes AFLM 2015 Brownlow backfill, status
telemetry, and D1 schema hygiene.

### Added in 6.1.0

- Migration `0049` classifies Windsor Park as an open-air ground
  (`roof = 'none'`), drops the unused `match_stats_refresh.provider_updated_at`
  column, and aligns `pav_matches_insert` with `0048` (`status = 'Complete'`).
- `POST /mcp/admin/backfill` accepts next-year upcoming seasons (current
  Melbourne year + 1) and supports `fixturesOnly` on year-range requests.

### Changed in 6.1.0

- Bumps `fitzroy` from `7.0.1` to `7.1.0`.
- `POST /mcp/admin/sync` and `POST /mcp/admin/backfill` now return HTTP 409
  `OPERATION_BUSY` when another operation holds the lease, matching every other
  admin route.
- `GET /mcp/admin/status` counts `sync:stats-refresh` failures in
  `degradation.partialStatsEvents` and resolves `coaching` current-season
  counts from the latest started AFLM season rather than the calendar year.
- `POST /mcp/admin/backfill-brownlow` skips cancelled regular-season matches
  when checking six-vote totals, rejects positive votes on cancelled matches,
  and applies season-aware team normalisation for pre-1997 Brisbane Bears.
- `GET /mcp/health` checks cron liveness against `sync:*` rows only, captures
  one timestamp per request, and projects only `timestamp`.
- Admin bearer-token comparison hashes both inputs with SHA-256 before
  constant-time byte comparison so token length cannot leak.
- Sandbox truncation reports the pre-truncation character length when partial
  cuts still exceed the cap.
- `schema` tool `player_career_arc` joins `player_season_pav` on `team_id` so
  mid-season club changes do not duplicate match totals.
- Coaching observation and status queries join `match_coaches` by home and away
  team keys without `COUNT(DISTINCT ...)` concatenation.
- `CLAUDE.md` symlinks to `AGENTS.md` to prevent drift.

### Removed in 6.1.0

- Retired `scripts/backfill-dob.mts` (direct remote-D1 writer outside the
  shared lease).
- Unused `runFitzroyOrThrow`, unused PAV/stats-refresh `holder` parameters, and
  leftover `"*"` entries in `ANALYTICS_COLUMNS`.

## [6.0.0] - 2026-11-10

This release comes out of a whole-repository audit. It unifies the admin
request and response contract, which breaks callers that send unknown keys or
parse the old busy shapes. It also cuts redundant D1 writes on every cron tick
and fixes health, marker and error-mapping bugs. The `code` sandbox query API
does not change.

### Breaking in 6.0.0

- Every admin route rejects unknown body keys. `backfill-brownlow` and
  `backfill-coaches` used to drop them.
- Every admin route reports a held lease as HTTP 409
  `{ "error": "operation lease held", "code": "OPERATION_BUSY", "busy": true }`.
- Request validation failures return HTTP 400 with the first problem. Checks
  that used to return 409, such as player identity group rules and `resume`
  without a digest, now return 400 with code `INVALID_REQUEST`.
- Paths under `/mcp/` other than `/mcp`, `/mcp/health` and `/mcp/admin/*`
  return 404 instead of reaching the MCP handler.
- A wrong media type on `/mcp` returns error `-32600`, not `-32700`.
- `/mcp/admin/status` `coaching.conflicts` counts canonical coach facts that
  differ from the latest FootyWire observation.

### Added in 6.0.0

- Migration `0047` indexes `sync_log` on `(type, timestamp)` and `timestamp`.
- Migration `0048` queues a PAV rebuild only when a match is or becomes
  `Complete`, so live score updates no longer rebuild a season every tick.

### Changed in 6.0.0

- Public health clears a competition error after the next successful pass,
  even one that changed nothing. Before, a quiet off-season could hold
  `/mcp/health` at 503 for three hours.
- A provider failure in one competition no longer stops the rest of the pass.
  An upcoming season logs its successful work under
  `sync:<competition>:upcoming`, so it cannot clear a current-season error.
- A `backfill-coaches` upstream failure returns HTTP 502 with code
  `SOURCE_UNAVAILABLE` and clears the public write marker. Before, it
  stranded the marker.
- An observed `schema` call can name a season the database does not hold, or
  hit a data update in progress. Both return an `isError` tool result instead
  of a JSON-RPC internal error.
- The `code` tool reads the sandbox reply with a 4 MiB cap.
- Identical lineup snapshots, PAV results, statistics queue rows, season
  inventories and season metadata no longer rewrite D1.
  `lineups_observed_at` records when the current snapshot was first seen.
- `sync_log` rejection and placeholder rows log only on change. Stored error
  text keeps at most 500 characters without URL query strings. The 90-day
  purge runs hourly.
- A completed match whose statistics keep failing stops retrying at day 37.
  An approved statistics refresh queues it again.
- A status change to anything but `Live` replaces `completed_quarter` and
  `live_period_status`, so a finished match drops a stale clock.
- Seasons before 2023, except AFLW `2022-S7`, fetch no lineups.
- `weatherUnavailable` in `/mcp/admin/status` counts only observed rows that
  have stopped retrying.
- The `undici` override is `^7.28.0`, and `@oxlint/plugins` matches the
  version that `vite-plus` bundles.
- The publish job runs the wrangler version pinned in `bun.lock` without a
  full install.

### Removed in 6.0.0

- `scripts/backfill-brownlow.ts`, `scripts/backfill-lineups.ts` and
  `scripts/refetch-lineups.ts`. The authenticated admin routes replace them.
- The unused `recalculatePav` and `calculateAllPav` functions.
- Ten finished design and research documents, now under `archive/docs/`.

## [5.1.0] - 2026-11-10

This release prepares the Worker for the 2027 season, which has no Opening
Round. It also gives every lifecycle the Worker persists one owning module.
`docs/state-machines.md` lists them. The `code` sandbox does not change.

### Added in 5.1.0

- The steady-state sync also covers each competition's next season, so a new
  fixture, its lineups and its forecasts load before the opening match. The
  provider names a season current only from its first bounce, so the 2027
  opener would otherwise have had none of them. `matches` therefore holds
  `Upcoming` rows for a season that has not started.
- If the provider cannot name a competition's current season, the latest
  stored started season stands in (`sync:season-fallback`). A newly listed
  season without round dates cannot halt every sync.

### Changed in 5.1.0

- The `schema` rounds note says Opening Round exists for AFLM 2024 to 2026
  only. AFLM 2027 starts at Round 1.
- fitzroy moves to 7.0.1, which renumbers AFL Tables rounds for an Opening
  Round in 2024 to 2026 only.
- The hourly coaching refresh follows the sync's current AFLM season instead of
  the calendar year. It no longer polls a season that has not started.
- `seasons.is_complete` is 1 when a season has matches and every one is
  `Complete` or `Cancelled`. Migration `0046` recomputes it, so AFLM 2015,
  VFL 2021 and VFLW 2021, each held open by a cancelled match, become
  complete. A season no longer reads complete while its last match is live.
- "Played" means `status = 'Complete'` everywhere (`src/lib/match-state.ts`).
  PAV, weather, coverage, health and status no longer infer it from scores
  or accept a NULL status.
- A failed forecast fetch retries after an hour (then 2, 4, 8, 16 and 24)
  instead of a day. A match that is backing off no longer takes a fetch slot.
- The cron's scheduled time decides which stages a tick runs, so a late
  start cannot drop the hourly statistics, coaching and weather work.
- A steady-state sync writes under `sync:steady:<competitions>`, so the cron
  recovers its own stranded write across a default-season rollover. A marker
  stranded by the previous Worker under the old name needs one manual
  `resume`.
- Repeating a completed identity repair whose write marker is still held now
  fails until repeated with `resume`, as weather repair already did.
- An operator-queued historical statistics request ends after one successful
  fetch. Migration `0046` ends the ones already fetched.
- `/mcp/admin/status` splits `statisticsDue` (scheduled) from the new
  `statisticsAwaitingOperator`. Backfill results add `statsPending`, and an
  approved statistics refresh adds `nextRetryAt`.

### Removed in 5.1.0

- Five unused completion helpers in `src/sync/upserts.ts`.

## [5.0.1] - 2026-10-17

This patch corrects `schema` tool examples and notes from an external v5
test report and repairs AFLM clearance totals. The `code` sandbox does not
change.

### Added in 5.0.1

- `v_integrity_clearances` lists `player_match_stats` rows whose
  `clearances` differs from `centre_clearances + stoppage_clearances`.

### Fixed in 5.0.1

- Migration `0045` repairs 1,793 AFLM `player_match_stats` rows (2012 to
  2020) whose `clearances` did not equal `centre_clearances +
  stoppage_clearances`. The historical import mixed AFL Tables and
  Footywire totals with Champion Data components. Champion Data (AFL API)
  wins, matching the source for 2021 onwards. The AFL API confirmed each row
  for its match and player. Components stay as stored and each total becomes
  their sum.
  `data/repairs/0045_clearance_totals.csv` holds the old and new values.
  PAV for AFLM 2012 to 2020 rebuilds on the next sync, so `mid_pav` can shift
  for affected players.
- `lineup_round_comparison` compares two matches by id instead of two
  round numbers. It binds competition, team name, current match id and
  previous match id. Each row gives the player id and the match id and date
  it came from. Double-game weeks and the 2010 Grand Final replay no longer
  repeat players or hide changes inside a round.
- `player_career_arc` selects `season_key` and groups by season, so AFLW
  2022-S6 and 2022-S7 come back as separate, labelled rows.
- The `ladder` example says it derives standings from played results only
  and applies no administrative adjustments. AFLM 2015 Adelaide and Geelong
  and AFLM 2013 Essendon are the examples given.
- The integrity note says `v_integrity_quarter_scores` also lists matches
  decided in extra time, such as match 409, because extra-time periods are
  not stored.
- The 5.0.0 entry and the docs now say a `code` syntax error carries a line
  and column only when the runtime reports a position. Production errors
  give the message and hint without one.

## [5.0.0] - 2026-10-17

This release has breaking changes to the MCP tool contract. It also moves
the repository to TypeScript standard v4.

### Changed in 5.0.0

- Breaking: the `code` tool rejects an unknown `competition` with an
  `isError` result that lists the valid codes. It no longer runs the code
  with the hint ignored. Calls that omit `competition` or set it to
  `null` behave as before.
- The Worker logs each failure as a JSON event with the error's tag and
  source frames, and never the raw error message. A failed `sync_log` purge
  now logs a `sync_log_purge_failed` event instead of failing silently.
- `initialize` negotiates protocol revisions 2025-11-25, 2025-06-18 and
  2025-03-26. It echoes a supported requested revision and otherwise
  answers 2025-11-25.
- `/mcp` answers 400 with error `-32600` when a request other than
  `initialize` carries an unsupported `MCP-Protocol-Version` header or
  2026-07-28 request metadata. Clients that speak both eras fall back to
  `initialize`.
- `/mcp` rejects request bodies over 4 MiB with 413, counted on the bytes
  received.
- 405 responses carry an `Allow` header. Errors for a request whose id is
  unknown carry `id: null` instead of `0`.
- Both tools carry a `title` and annotations that mark them read-only,
  non-destructive, idempotent and closed-world. `initialize` returns
  server instructions to call `schema` before the first `code` call.
- Agent guidance has one home per rule. The `code` tool description holds
  the competition-filter rule, and tool descriptions no longer repeat the
  call-`schema`-first rule. The `schema` description lists the same valid
  calls as its argument errors.
- `schema` results and object `code` results add `structuredContent`
  next to the unchanged text block. Other `code` results stay text only.
- Breaking: `tools/call` naming an unknown tool returns JSON-RPC error
  `-32602` instead of an `isError` result.
- `schema` argument errors now name the failing key, for example
  `Expected boolean at "includeObserved"` or
  `Expected no excess property at "table"`. Every `schema` argument error
  ends with the usage hint that lists the valid calls. Contract errors such
  as a missing `season` keep their existing text.
- Breaking: `tools/call` with a non-string tool `name` returns `-32602` with
  `Missing tool name`. It used to return an `Unknown tool` result. A missing
  `name` already returned `Missing tool name`.
- The `code` tool's read-only SQL guard is tighter.
- The `mcp:client` log event adds `metaProtocolVersion`, the 2026-07-28
  `_meta` protocol version marker, or `null` when a request has none.
- Breaking: a request without an `id` is a JSON-RPC notification. `/mcp`
  answers it with 202 and no body and does not run it. It used to run and
  reply with `id: 0`. `notifications/*` messages behave as before.
- `/mcp` accepts JSON-RPC batches from 2025-03-26 clients, which send no
  `MCP-Protocol-Version` header or send 2025-03-26. A batch holds at most
  20 messages, and each message after the first takes one more rate-limit
  token. `initialize` inside a batch gets a `-32600` error. Under
  2025-06-18 and 2025-11-25 an array still returns 400.
- Breaking: the `code` tool rejects arguments it does not declare with an
  `isError` result that names the key and lists the valid arguments. It
  used to ignore them. `competition: null` still counts as omitted.
- `schema` output is 17% smaller and puts the query API and shared rules
  first. It corrects stale notes. The `ladder` example counts only
  completed home-and-away matches, and `lineup_round_comparison` stays
  within one season.
- `schema` with `competition` alone also filters
  `coverage_contract.coaching_contract` to that competition.
- `schema` no longer documents the internal coach import tables
  `coach_backfill_progress`, `coach_import_pages` and
  `coach_import_diagnostics`.
- Breaking: the `code` tool asks for JavaScript instead of TypeScript,
  because the sandbox runs JavaScript only. Its description states that
  TypeScript syntax is not supported and declares the `db` API it exposes:
  `prepare`, `bind`, `all` and `first`.
- The `code` tool accepts code in a Markdown fence and a single
  `async () => { ... }` function. Code that returns nothing gets a clear
  error instead of `Unexpected end of JSON input`. Syntax errors show the
  parser message, plus a JavaScript hint when the code holds TypeScript
  syntax. The `tool:code` log event adds `outcome` and, on failure,
  `errorClass`.
- Breaking: `code` results over 100,000 characters come back shortened
  but still valid JSON, instead of as a string cut at 1,000,000
  characters. A long array keeps its first items and ends with a
  `--- TRUNCATED ---` notice that gives the full count. A long string keeps
  its start and states its full length. Shortened object results keep
  `structuredContent`.
- The `code` tool returns what the code writes with `console.log`,
  `info`, `warn`, `error` and `debug`, after a result or an error, in a
  separate `Console output:` text block. It keeps 100 lines and 10,000
  characters at most. The lines never reach the server logs.
- A `code` call that times out returns the console lines written before
  the timeout. The sandbox stops waiting on the code just inside the
  30-second budget, and the Worker keeps its own timeout as a backstop.
- A `code` syntax error names the line and column in the submitted code,
  such as `SyntaxError: Unexpected token ':' (line 1, column 13)`, only when
  the runtime reports a position. Local `workerd` reports one, but production
  has not, so production errors give the message without a position. The
  position is also left out when it falls outside the submitted code.

### Fixed in 5.0.0

- The scheduled sync now resumes a public write marker left by its own
  interrupted run, such as after a D1 connection drop, and logs
  `sync:recovered`. Before, every later tick failed until an operator resumed
  it. Backfills and other operations still require explicit recovery.

### Internal Changes in 5.0.0

- `effect/Schema` replaces Zod for every boundary decode: MCP and admin
  request bodies, Open-Meteo payloads, D1 rows and stored JSON.
- Vite+ (`vp`) replaces Biome. `oxfmt` formats, `oxlint` lints with type
  information, and Vitest runs the tests. `bun run check` also runs `tsc`
  on each tsconfig.
- Separate tsconfig projects cover Worker source, tests and Node scripts.
  New compiler flags: `noImplicitOverride`, `verbatimModuleSyntax`,
  `noPropertyAccessFromIndexSignature` and `isolatedDeclarations`.
- Golden contract tests pin the MCP wire format under
  `test/fixtures/golden/mcp/`. CI fails when a golden file is missing.
- Tests mirror the `src/` layout. Tests that need the Workers pool end in
  `.worker.test.ts`, and no test mocks a module.
- ADR 0001 and ADR 0002 record the deliberate deviations from the
  standard: the minimal-Worker shape and the hand-rolled MCP protocol.
- The repository waits to adopt `@effect/vitest` until
  `@cloudflare/vitest-pool-workers` supports Vitest 5.
- CI bundles the Worker with `wrangler deploy --dry-run` after the tests.
- `package.json` pins `@cloudflare/vitest-pool-workers` to the exact locked
  version.
- Workers-pool tests time out after 15 seconds instead of 5, because
  isolates contend for CPU when every test file runs at once.

## [4.0.11] - 2026-10-17

This patch tightens MCP request media-type validation.

### Changed in 4.0.11

- `/mcp` accepts a POST body only when its media type is exactly
  `application/json`. Parameters such as `charset` are still accepted.
- `/mcp` logs each request's `Origin` and protocol version as a structured
  `mcp:client` event.

## [4.0.10] - 2026-10-14

This patch moves the sync pipeline to fitzroy 7. Synced data does not change.

### Changed in 4.0.10

- Upgrade fitzroy from 6.0.0 to 7.0.0 and add its `effect` peer dependency.
  fitzroy 7 returns Effects. `src/lib/fitzroy.ts` runs them on one runtime per
  isolate, so the AFL API token stays cached across requests as before.
- Port the backfill scripts to fitzroy 7. `backfill-dob.mts` uses the
  `Fryzigg` and `AflTables` services in place of the removed client classes.

### Fixed in 4.0.10

- `backfill-brownlow.ts` and `diagnose-brownlow-gaps.ts` read
  `fetchPlayerStats` results as the `{ stats, failedMatchIds }` envelope
  instead of iterating the envelope itself.

## [4.0.9] - 2026-10-05

This patch retries safe fenced reads after transient connection loss.

### Fixed

- Retry fenced SELECT reads twice after transient D1 connection loss, with
  bounded delays and jitter. Every attempt rechecks operation ownership.
- Keep mutation calls and shared batches to one attempt. Exhausted reads and lost
  leases retain the public write marker for explicit operator recovery.

## [4.0.8] - 2026-10-04

Preserve distinct weather samples when local clocks repeat.

### Fixed in 4.0.8

- Request UTC epoch timestamps from Open-Meteo and aggregate exact elapsed-hour
  samples across daylight saving changes. Legacy local-time captures retain
  their conservative unknown values for ambiguous repeated hours.
- Preserve existing daily retry deadlines so partial windows recover through
  their scheduled retry rather than an invented observation time.

## [4.0.7] - 2026-10-04

Keep historical backfills under explicit operator control.

### Fixed in 4.0.7

- Separate scheduled statistics checkpoints from historical operator work.
  Recent fixtures retain their full day-30 schedule and failure retries.
  Historical checkpoints require exact-season or approved operation requests
  and cannot consume the hourly refresh budget.

## [4.0.6] - 2026-10-04

Restore the verified season-seven lineup backfill.

### Fixed in 4.0.6

- Ingest AFLW season-seven rosters when their complete player-team selections
  agree with recorded appearances. Preserve historical announced-team guards
  for other pre-2023 seasons and reject unmatched selections.

## [4.0.5] - 2026-10-04

Correct lineup flags and expose unknown retirement status honestly. Support
reviewed weather refresh after fixture corrections.

### Fixed in 4.0.5

- Correct interchange rows marked as dedicated substitutes. Retain genuine
  `SUB` flags. Preserve imported retirement bits as `legacy_is_retired` and
  leave `is_retired` unknown until source evidence establishes the status.
- Recompute weather for one reviewed fixture with a digest-bound checkpoint,
  exact-scope recovery and idempotent reruns. Source failures retain unknown
  values and real daily retry schedules.
- Invalidate cached weather when kickoff or canonical venue context changes.
- Remove stale quarter-score and Brownlow year limits from coverage metadata.
  Player metadata has partial coverage rather than a completeness guarantee.

## [4.0.4] - 2026-10-04

Split verified people whose appearances share an existing identity.

### Added in 4.0.4

- Allow scoped appearance reassignment to an unused explicit target with a
  reviewed `newPerson` biography and source evidence. Create the person and
  reassign references in one fenced transaction. A failure rolls back creation
  and retains the exact operation marker for recovery.

## [4.0.3] - 2026-10-04

Separate fixture corrections from player ingestion and support scoped identity
repairs with an explicit retained target.

### Added in 4.0.3

- Accept `fixturesOnly: true` for exact-season backfills. Refresh fixture
  metadata without fetching statistics, lineups or weather. Rebuild affected
  PAV and bind recovery to the same refresh mode.
- Accept `canonicalId` for exact appearance reassignments between separate
  people. Retain both historical identities and bind the target to the repair
  digest. Whole-person merges still retain the lowest ID.

## [4.0.2] - 2026-10-04

Complete historical coaching imports within the database request budget.

### Fixed in 4.0.2

- Read season reconciliation inputs together and batch coaching observations,
  assignments and provider links. Retain the interrupted operation marker and
  source checkpoint for explicit recovery after a failed import.

## [4.0.1] - 2026-10-04

Enable explicit season keys after deploying compatible consumers.

### Changed in 4.0.1

- Activate migration `0040` after deploying compatible consumers. Preserve
  existing season IDs and pending derived work while allowing both AFLW 2022
  seasons and rejecting ambiguous season keys.

## [4.0.0] - 2026-10-04

Version 4 distinguishes competition seasons and adds reviewed repair operations.
The expansion deployment retains calendar-year uniqueness until compatible
consumers permit the separate season-key schema transition.

### Changed in 4.0.0

- AFLW 2022 requests require `2022-S6` or `2022-S7`. Ordinary years remain
  valid.
  Coverage contract v4 exposes canonical selectors and ambiguity errors.
- Statistics refresh per match with persisted retries and exact scopes that
  resume after interruption.
  Partial responses preserve known values and each pass fetches at most 20
  matches.
- Verified player repairs require reviewed digests and recorded source evidence.
  Exact-match reassignment keeps separate people and their histories distinct.
- Shared leases and public write markers fence all repair batches. Interrupted
  operations require explicit recovery and stale owners cannot finish a write.
- PAV replacement removes obsolete combinations atomically. Required missing
  inputs remain unknown, and cancelled or live matches do not contribute.
- Weather retries incomplete observations, respects unknown kickoff times and
  measures elapsed windows across Melbourne daylight-saving changes.
- Coverage includes source-backed field support, inventory denominators and
  unresolved refresh diagnostics. An hourly audit identifies specific records.
- Windsor Park uses verified council coordinates. Historical Bears
  reconciliation
  requires a reviewed preview before coaching imports.
- Fitzroy 6 replaces the prior library dependency. The unbounded PAV endpoint
  returns HTTP 410 and the obsolete `skipPav` backfill flag fails validation.

The 4.0.0 release shipped with a remediation guide covering deployment order,
exact request scopes, recovery procedures and the staged schema transition.

## Earlier Releases

Read the [archived release notes](archive/changelog-pre-v4.md) for versions
before 4.0.0.
