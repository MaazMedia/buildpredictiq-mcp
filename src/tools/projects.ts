// List the signed-in user's construction project risk analyses by reading
// Supabase REST directly with the session JWT. Reads the shared PresciaIQ
// Supabase (BuildPredictIQ rows carry Residential/Infrastructure/Healthcare
// "platform" and risk_score / risk_band in `prediction`).
import { getAccessToken, getSession } from "../auth.js";

const SUPABASE_URL = process.env.BPIQ_SUPABASE_URL ?? "";
const SUPABASE_ANON_KEY = process.env.BPIQ_SUPABASE_ANON_KEY ?? "";

type Row = {
  id: string;
  user_id: string;
  name: string | null;
  company_name: string | null;
  platform: string | null;
  budget: number | null;
  duration: number | null;
  status: string | null;
  prediction: Record<string, unknown> | null;
  form_data: Record<string, unknown> | null;
  created_at?: string;
};

function pickRiskScore(r: Row): number | null {
  const p = (r.prediction ?? {}) as any;
  const cands = [p.risk_score, p.riskScore, p.score, p.overall_risk];
  for (const v of cands) { const n = Number(v); if (Number.isFinite(n)) return n; }
  return null;
}
function band(s: number | null): string {
  if (s == null) return "unknown";
  if (s >= 80) return "critical";
  if (s >= 65) return "high";
  if (s >= 45) return "medium";
  return "low";
}

export async function listProjects(limit = 25) {
  const token = getAccessToken();
  const session = getSession();
  if (!token) throw new Error("Not signed in. Set BPIQ_BOOTSTRAP_JWT or call sign_in first.");
  if (!SUPABASE_URL || !SUPABASE_ANON_KEY) throw new Error("BPIQ_SUPABASE_URL / BPIQ_SUPABASE_ANON_KEY must be set.");

  const url = new URL(`${SUPABASE_URL}/rest/v1/campaigns`);
  url.searchParams.set("select", "id,user_id,name,company_name,platform,budget,duration,status,prediction,form_data,created_at");
  url.searchParams.set("order", "created_at.desc");
  url.searchParams.set("limit", String(limit));
  const uid = session?.user?.id;
  if (uid) url.searchParams.set("user_id", `eq.${uid}`);

  const r = await fetch(url.toString(), {
    headers: { apikey: SUPABASE_ANON_KEY, Authorization: `Bearer ${token}`, Accept: "application/json" },
  });
  if (!r.ok) throw new Error(`Supabase REST ${r.status}: ${(await r.text()).slice(0, 500)}`);
  const rows = (await r.json()) as Row[];
  const projects = rows.map((row) => {
    const score = pickRiskScore(row);
    const p = (row.prediction ?? {}) as any;
    return {
      id: row.id,
      projectName: row.name ?? "(unnamed project)",
      builder: row.company_name,
      sector: row.platform,
      budgetAUD: row.budget,
      durationDays: row.duration,
      status: row.status,
      riskScore: score,
      riskBand: p.risk_band ?? band(score),
      topDrivers: p.drivers ?? null,
      note: p.note ?? null,
      location: (row.form_data as any)?.location ?? null,
      stage: (row.form_data as any)?.stage ?? null,
      createdAt: row.created_at ?? null,
    };
  });
  projects.sort((a, b) => (b.riskScore ?? -1) - (a.riskScore ?? -1));
  return { count: projects.length, projects };
}
