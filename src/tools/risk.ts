import { apiFetch } from "../api.js";
import { requireSignIn } from "../auth.js";
import { readRisks } from "./projects.js";
import type { AnalyzeRiskInput } from "../schemas.js";
import type { z } from "zod";

type Input = z.infer<typeof AnalyzeRiskInput>;

interface RawAnalyzeResponse {
  raw: string;
  sources: unknown[];
}

/**
 * POST /api/analyze-risk
 * The server expects { params, files, textInput } and returns { raw, sources }.
 * We alias `raw` as `markdown` in the MCP response for clarity.
 */
export async function analyzeRisk(input: Input) {
  requireSignIn();
  const body = {
    params: input.project,
    textInput: input.textInput ?? "",
    files: input.files ?? [],
  };
  const data = await apiFetch<RawAnalyzeResponse>("/api/analyze-risk", {
    method: "POST",
    body,
  });
  return {
    risks: readRisks(data.raw),
    markdown: data.raw,
    sources: data.sources ?? [],
  };
}
