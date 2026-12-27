import { getSession } from "../auth.js";
import { selectRows } from "../supabaseRest.js";

interface AnalysisRow {
  id: number | string;
  project_name: string | null;
  analysis_type: string | null;
  created_at: string | null;
  metadata: Record<string, unknown> | null;
}

const COLUMNS = "id,project_name,analysis_type,created_at,metadata";

const text = (value: unknown): string | null =>
  typeof value === "string" && value.trim() ? value : null;

/** Website reports keep details under metadata.params and the report under metadata.raw. */
function details(row: AnalysisRow) {
  const meta = row.metadata ?? {};
  const params = (meta.params && typeof meta.params === "object" ? meta.params : {}) as Record<string, unknown>;
  return {
    id: String(row.id),
    projectName: row.project_name || "Untitled project",
    location: text(params.location) ?? text(meta.location),
    projectType: text(params.type) ?? text(meta.projectType),
    budget: text(params.budget) ?? text(meta.budget),
    timeline: text(params.timeline) ?? text(meta.timeline),
    phase: text(params.phase) ?? text(meta.phase),
    createdAt: row.created_at,
    report: text(meta.raw) ?? text(meta.reportMarkdown),
    sources: Array.isArray(meta.sources) ? meta.sources : [],
  };
}

/** Risk level per section, read from the report's own "Probability" and "Impact" lines. */
export function readRisks(report: string) {
  return report
    .split(/^##\s+/m)
    .slice(1)
    .flatMap((section) => {
      const title = section.split("\n", 1)[0].replace(/^\d+\.\s*/, "").trim();
      const probability = /Probability[:*\s]*\[?(\d{1,3})\s*\]?\s*%/i.exec(section)?.[1];
      if (!probability) return [];
      return [{
        risk: title,
        probability: Number(probability),
        impact: /Impact[:*\s]*\[?(High|Medium|Low)/i.exec(section)?.[1] ?? null,
      }];
    });
}

function userId(): string {
  const id = getSession()?.user?.id;
  if (!id) throw new Error("Not signed in. Call sign_in first.");
  return id;
}

export async function listProjects(limit = 25) {
  const rows = await selectRows<AnalysisRow>("analyses", {
    select: COLUMNS,
    user_id: `eq.${userId()}`,
    order: "created_at.desc",
    limit: String(limit),
  });
  const projects = rows.map((row) => {
    const { report, sources: _sources, ...project } = details(row);
    return { ...project, hasReport: report !== null, risks: report ? readRisks(report) : [] };
  });
  return { count: projects.length, projects };
}

export async function getProject(id: string) {
  const rows = await selectRows<AnalysisRow>("analyses", {
    select: COLUMNS,
    user_id: `eq.${userId()}`,
    id: `eq.${id}`,
  });
  if (rows.length === 0) throw new Error(`No saved analysis ${id} in this account.`);
  const { report, ...project } = details(rows[0]);
  return {
    ...project,
    risks: report ? readRisks(report) : [],
    markdown: report ?? "The full report was not stored for this analysis.",
  };
}

export async function getUsage() {
  const rows = await selectRows<{
    has_access: boolean | null;
    subscription_type: string | null;
    uses_remaining: number | null;
  }>("user_profiles", { select: "has_access,subscription_type,uses_remaining", id: `eq.${userId()}` });
  const profile = rows[0];
  const unlimited = profile?.has_access === true && profile.subscription_type === "enterprise";
  const usesRemaining = profile?.has_access ? (profile.uses_remaining ?? 0) : 0;
  return {
    hasAccess: profile?.has_access === true,
    plan: profile?.subscription_type ?? "none",
    usesRemaining: unlimited ? null : usesRemaining,
    unlimited,
    canAnalyze: unlimited || usesRemaining > 0,
  };
}
