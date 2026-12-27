import assert from "node:assert/strict";
import http from "node:http";
import type { AddressInfo } from "node:net";
import { after, before, test } from "node:test";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StdioClientTransport } from "@modelcontextprotocol/sdk/client/stdio.js";

const REPORT = `## 1. Geotechnical Risk
**Probability:** 62%
**Impact:** High
Clay.

## 2. Financial Risk
Probability: 40%
Impact: Medium
Escalation.`;

const ROWS = [
  { id: 2, project_name: "Tower", analysis_type: "standard", created_at: "2026-12-26", metadata: { params: { location: "Sydney", type: "High-Rise" }, raw: REPORT, sources: [] } },
  { id: 1, project_name: "Yard", analysis_type: "standard", created_at: "2026-01-01", metadata: { location: "Perth" } },
];

const calls: { path: string; query: URLSearchParams; auth?: string; body: any }[] = [];
let server: http.Server;
let client: Client;

const call = async (name: string, args: Record<string, unknown> = {}) => {
  const res = await client.callTool({ name, arguments: args });
  const text = (res.content as { text: string }[])[0].text;
  return { error: res.isError === true, text, json: () => JSON.parse(text) };
};

before(async () => {
  // Stands in for Supabase and the BuildPredictIQ API
  server = http.createServer(async (req, res) => {
    let raw = "";
    for await (const chunk of req) raw += chunk;
    const url = new URL(req.url!, "http://x");
    const send = (status: number, data: unknown) => {
      res.writeHead(status, { "content-type": "application/json" });
      res.end(JSON.stringify(data));
    };
    if (url.pathname === "/auth/v1/token") {
      return send(200, { access_token: "t", refresh_token: "r", token_type: "bearer", expires_in: 3600, user: { id: "u1", email: "test@example.com" } });
    }
    calls.push({ path: url.pathname, query: url.searchParams, auth: req.headers.authorization, body: raw ? JSON.parse(raw) : undefined });
    if (req.headers.authorization !== "Bearer t") return send(401, { error: "Please sign in" });
    if (url.pathname === "/rest/v1/analyses") {
      const id = url.searchParams.get("id")?.slice(3);
      return send(200, id ? ROWS.filter((r) => String(r.id) === id) : ROWS);
    }
    if (url.pathname === "/rest/v1/user_profiles") return send(200, [{ has_access: true, subscription_type: "professional", uses_remaining: 4 }]);
    if (url.pathname === "/api/analyze-risk") return send(200, { raw: REPORT, sources: [{ web: { uri: "https://example.com" } }] });
    return send(200, { success: true });
  });
  await new Promise<void>((r) => server.listen(0, "127.0.0.1", r));
  const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  client = new Client({ name: "test", version: "1" });
  await client.connect(new StdioClientTransport({
    command: process.execPath,
    args: ["--import", "tsx", "src/index.ts"],
    env: { PATH: process.env.PATH!, BPIQ_API_URL: base, BPIQ_SUPABASE_URL: base, BPIQ_SUPABASE_ANON_KEY: "anon" },
  }));
});
after(async () => { await client.close(); server.close(); });

test("nothing is sent before sign in", async () => {
  for (const [name, args] of [["analyze_risk", { project: { name: "A", location: "B" } }], ["list_projects", {}], ["get_usage", {}]] as const) {
    const res = await call(name, args);
    assert.ok(res.error);
    assert.match(res.text, /sign_in/);
  }
  assert.equal(calls.length, 0);
  assert.equal((await call("sign_in", { email: "test@example.com", password: "x" })).error, false);
});

test("get_usage shows what is left", async () => {
  assert.deepEqual((await call("get_usage")).json(), { hasAccess: true, plan: "professional", usesRemaining: 4, unlimited: false, canAnalyze: true });
});

test("analyze_risk needs only a name and location, and returns the risks", async () => {
  const res = await call("analyze_risk", { project: { name: "Tower", location: "Sydney" } });
  assert.equal(res.error, false, res.text);
  const { risks, markdown, sources } = res.json();
  assert.deepEqual(risks[0], { risk: "Geotechnical Risk", probability: 62, impact: "High" });
  assert.equal(risks.length, 2);
  assert.equal(markdown, REPORT);
  assert.equal(sources.length, 1);
  assert.equal(calls.at(-1)!.body.params.budget, "Not specified");
});

test("list_projects and get_project read saved reports, old and new", async () => {
  const { projects } = (await call("list_projects")).json();
  assert.equal(calls.at(-1)!.query.get("user_id"), "eq.u1");
  assert.deepEqual(projects.map((p: any) => [p.location, p.hasReport, p.risks.length]), [["Sydney", true, 2], ["Perth", false, 0]]);
  assert.equal((await call("get_project", { id: "2" })).json().markdown, REPORT);
  assert.ok((await call("get_project", { id: "99" })).error);
});

test("verify_payment sends only the session id", async () => {
  await call("verify_payment", { sessionId: "cs_1" });
  assert.deepEqual(calls.at(-1)!.body, { sessionId: "cs_1" });
});
