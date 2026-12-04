import { env } from "cloudflare:test";
import { afterEach, describe, expect, it, vi } from "vitest";

import { requestUrl, testCtx } from "#test/fixtures";
import worker from "../src/index";
import type { Env } from "../src/types";

const stubCtx = testCtx();

const ADMIN_TOKEN = "test-admin-token";
const authedEnv: Env = { ...env, ADMIN_TOKEN };

function makeRequest(token: string | null = ADMIN_TOKEN): Request {
  const headers: Record<string, string> = {};
  if (token !== null) {
    headers["Authorization"] = `Bearer ${token}`;
  }
  return new Request("https://afl.test/mcp/admin/sync", {
    method: "POST",
    headers,
  });
}

describe("POST /mcp/admin/sync — authentication", () => {
  it("returns 401 without an Authorization header", async () => {
    const res = await worker.fetch(makeRequest(null), authedEnv, stubCtx);
    expect(res.status).toBe(401);
  });

  it("returns 401 with a wrong token", async () => {
    const res = await worker.fetch(makeRequest("wrong-token"), authedEnv, stubCtx);
    expect(res.status).toBe(401);
  });
});

describe("POST /mcp/admin/sync — response shape", () => {
  afterEach(async () => {
    vi.unstubAllGlobals();
    // Reset the sync lease so other tests start with a clean slate.
    await env.DB.prepare(
      "UPDATE sync_lease SET holder = NULL, acquired_at = NULL WHERE id = 1",
    ).run();
  });

  it("returns 409 OPERATION_BUSY without logging sync:lease when another operation holds the lease", async () => {
    await env.DB.prepare(
      "UPDATE sync_lease SET holder = 'test', acquired_at = datetime('now') WHERE id = 1",
    ).run();

    const res = await worker.fetch(makeRequest(), authedEnv, stubCtx);
    expect(res.status).toBe(409);
    expect(await res.json()).toEqual({
      error: "operation lease held",
      code: "OPERATION_BUSY",
      busy: true,
    });
    expect(
      await env.DB.prepare("SELECT COUNT(*) AS n FROM sync_log WHERE type = 'sync:lease'").first(),
    ).toEqual({ n: 0 });
  });

  it("returns 200 with a results array when the lease is free", async () => {
    vi.stubGlobal("fetch", async (input: RequestInfo | URL) => {
      const url = requestUrl(input);
      if (url.endsWith("/WMCTok")) return Response.json({ token: "test-token" });
      if (url.includes("/compseasons?")) {
        const compId = Number(/\/competitions\/(\d+)\//.exec(url)?.[1] ?? 1);
        return Response.json({ compSeasons: [{ id: 80 + compId, name: "2026 Season" }] });
      }
      if (url.includes("/rounds?"))
        return Response.json({
          rounds: [
            {
              id: 1,
              providerId: "TEST-R1",
              name: "Round 1",
              roundNumber: 1,
              utcStartTime: "2026-03-19T08:30:00Z",
            },
          ],
        });
      if (url.includes("/matchItems/round/")) return Response.json({ items: [] });
      return new Response("unexpected", { status: 404 });
    });

    const res = await worker.fetch(makeRequest(), authedEnv, stubCtx);
    expect(res.status).toBe(200);
    const body = await res.json<{ status: string; results: unknown }>();
    expect(body.status).toBe("ok");
    expect(Array.isArray(body.results)).toBe(true);
    expect(body.results).toHaveLength(4);
  });
});

describe("POST /mcp/admin/sync request validation", () => {
  it.each(['{"resume":"true"}', '{"season":2022}', "{"])(
    "rejects invalid recovery input %s before acquiring a lease",
    async (body) => {
      const request = new Request("https://afl.test/mcp/admin/sync", {
        method: "POST",
        headers: { Authorization: `Bearer ${ADMIN_TOKEN}` },
        body,
      });
      const response = await worker.fetch(request, authedEnv, stubCtx);
      expect(response.status).toBe(400);
      expect(
        await env.DB.prepare("SELECT holder FROM sync_lease WHERE id = 1").first("holder"),
      ).toBeNull();
    },
  );
});
