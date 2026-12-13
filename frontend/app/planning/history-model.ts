export type Method = "median" | "average";
export type Key = "planned" | "forced_outage";

interface Model {
  estimate: number;
  mae: number | null;
  projected_total: number | null;
}
export interface Metric {
  training: number;
  tested: number;
  total: number | null;
  models: Record<Method | "last", Model> | null;
}
export interface Scope {
  asset: string | null;
  training: number;
  tested: number;
  metrics: Record<Key, Metric>;
}
export interface History {
  scopes: Scope[];
  first: string;
  last: string;
  digest: string;
  evidence: {
    order_id: string;
    asset_id: string;
    kind: Key;
    stopped_at: string;
    restored_at: string;
    hours: number;
    partition: "training" | "test";
  }[];
}
export function downloadText(name: string, text: string) {
  const url = URL.createObjectURL(new Blob([text], { type: "text/csv" }));
  Object.assign(document.createElement("a"), {
    href: url,
    download: name,
  }).click();
  URL.revokeObjectURL(url);
}

export function exportEvidence(history: History, scope: Scope, method: Method) {
  const rows = history.evidence
    .filter((r) => !scope.asset || r.asset_id === scope.asset)
    .map((r) => {
      const hours = scope.metrics[r.kind].models;
      const test = r.partition === "test";
      return {
        ...r,
        source: "kelmarsh_v4",
        sha256: history.digest,
        test_from: "2018-01-01",
        scope: scope.asset ?? "All assets",
        method,
        estimate_hours: test ? hours?.[method].estimate : null,
        last_hours: test ? hours?.last.estimate : null,
      };
    });
  downloadText(
    "validation_" + history.digest.slice(0, 10) + ".csv",
    [Object.keys(rows[0]), ...rows.map(Object.values)]
      .map((r) => r.join(","))
      .join("\n"),
  );
}
