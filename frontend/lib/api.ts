export interface Asset {
  id: string;
  name: string;
  area: string;
  scenario_id: string;
  severity: string;
  abnormal: string[];
  incomplete: boolean;
  thresholds: Record<string, number>;
}
export interface Scenario {
  id: string;
  equipment_id: string;
  title: string;
  summary: string;
}
export interface Claim {
  text: string;
  evidence_ids: string[];
  confidence?: string;
  cause?: string;
}
export interface Evidence {
  id: string;
  source: string;
  tool: string;
  summary: string;
  values: Record<string, unknown>;
}
export interface Verdict {
  verdict: string;
  supported_claims: Claim[];
  unsupported_claims: Claim[];
  contradictions: Claim[];
  alternative_hypotheses: Claim[];
  missing_evidence: string[];
  revision_instructions: string[];
}
export interface Report {
  incident_summary: string;
  severity: string;
  observed_anomalies: Claim[];
  ranked_hypotheses: Claim[];
  contradictory_evidence: Claim[];
  confidence_assessment: Claim;
  recommended_actions: Claim[];
  missing_information: string[];
  critic_verdict: Verdict;
  approval_status: string;
  supporting_evidence: Evidence[];
}
export interface Run {
  id: string;
  status: string;
  mock: boolean;
  mode: string;
  model: string;
  started_at: string;
  incident: { equipment_id: string; scenario_id: string; summary: string };
  metrics: {
    latency_ms: number;
    refinements: number;
    tool_calls: number;
    model_calls: number;
    agent_latency_ms: Record<string, number>;
  };
  report: Report | null;
  findings: Record<string, Claim[]>;
  error: string | null;
  ticket_id: string | null;
  decision: { decision: string; reason: string } | null;
}
export interface EventRow {
  sequence: number;
  timestamp: string;
  kind: string;
  actor: string;
  detail: string;
}
export interface TrendAnalysis {
  trends: Record<string, { reference: number; recent: number; direction: string }>;
}
export interface Series {
  analysis?: TrendAnalysis;
  equipment_id: string;
  units: Record<string, string>;
  samples: Record<string, number | null>[];
}
/** A simulated window from the sandbox: same shape as a recorded one, plus its inputs. */
export interface SandboxWindow extends Series {
  sandbox_id: string;
  fault: string;
  severity: number;
  onset_minute: number;
  seed: number;
}
/** An operator's CSV after the server checked it. Kept in the browser only. */
export interface ImportedWindow extends Series {
  import_id: string;
  rows: number;
  ignored_columns: string[];
  file_name: string;
  csv: string;
}
export interface Summary {
  mode: string;
  mock: boolean;
  model: string;
  n: number;
  accuracy: number;
  completion_rate: number;
  evidence_validity: number | null;
  unsupported_claim_rate: number | null;
  contradiction_detection: number | null;
  abstention_accuracy: number;
  p50_ms: number;
  p95_ms: number;
  mean_tokens: number | null;
  mean_cost_usd: number | null;
  failure_rate: number;
  mean_tool_calls: number;
}
export async function api<T>(path: string, init?: RequestInit): Promise<T> {
  const r = await fetch(path.startsWith("/health") ? path : "/api/v1" + path, {
    cache: "no-store",
    ...init,
  });
  if (!r.ok) {
    const body = await r.json().catch(() => ({}));
    throw Error(body.error || "Request failed (" + r.status + ")");
  }
  return r.json();
}
export const human = (v: string) => v.replaceAll("_", " ");
export const fmt = (v: number) =>
  new Intl.NumberFormat("en", { maximumFractionDigits: 2 }).format(v);
/** One number format for readings and limits: grouped thousands, whole rpm, at most two decimals elsewhere. */
export const fmtUnit = (v: number, unit?: string) =>
  new Intl.NumberFormat("en", {
    maximumFractionDigits: unit === "rpm" ? 0 : 2,
  }).format(v);
