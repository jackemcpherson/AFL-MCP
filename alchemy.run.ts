import * as Cloudflare from "@alchemy.run/cloudflare";
import * as Alchemy from "alchemy";
import * as RemovalPolicy from "alchemy/RemovalPolicy";
import * as Effect from "effect/Effect";

const ACCOUNT_ID = "3fe79ca9bd3dfd5397249c39ec674a25";
const ZONE_ID = "394852d08155af9e73539f926f4cd4f4";
const AFL_STATS_D1_ID = "fe1c1a89-805f-481d-9ba0-b9f8dee04a36";

export default Alchemy.Stack(
  "afl-mcp",
  {
    providers: Cloudflare.providers(),
    state: Cloudflare.state({ accountId: ACCOUNT_ID }),
  },
  Effect.gen(function* () {
    const aflStatsDb = Cloudflare.D1.Database.lookup({
      databaseId: AFL_STATS_D1_ID,
    });

    const worker = yield* Cloudflare.Worker("afl-mcp", {
      name: "afl-mcp",
      main: "./src/index.ts",
      compatibility: {
        date: "2026-04-01",
        flags: ["no_nodejs_compat"],
      },
      workersDev: false,
      crons: ["*/5 * * * *"],
      routes: [
        {
          pattern: "afl.jackemcpherson.com/*",
          zoneId: ZONE_ID,
        },
      ],
      observability: {
        enabled: true,
        headSamplingRate: 1,
        logs: {
          enabled: true,
          invocationLogs: true,
          persist: true,
          headSamplingRate: 1,
        },
        traces: {
          enabled: false,
          persist: true,
          headSamplingRate: 1,
        },
      },
      env: {
        DB: aflStatsDb,
        LOADER: Cloudflare.WorkerLoader("LOADER"),
        MCP_RATE_LIMIT: Cloudflare.RateLimit("MCP_RATE_LIMIT", {
          namespaceId: "1001",
          simple: { limit: 60, period: 60 },
        }),
        CODE_TOOL_DISABLED: "false",
        SYNC_PAUSED: "false",
      },
    }).pipe(RemovalPolicy.protect());

    yield* worker.bind`ADMIN_TOKEN`({
      bindings: [{ type: "inherit", name: "ADMIN_TOKEN" }],
    });

    return {
      workerName: worker.workerName,
    };
  }),
);
