"use client";
import { useEffect, useState } from "react";
import { api, human, fmt, type Summary } from "@/lib/api";
import { Empty } from "@/components/common";
export default function Benchmarks() {
  const [rows, setRows] = useState<Summary[]>([]),
    [loading, setLoading] = useState(true),
    [error, setError] = useState("");
  useEffect(() => {
    api<{ summary: Summary[] }>("/benchmarks")
      .then((x) => setRows(x.summary))
      .catch((e) => setError(e.message))
      .finally(() => setLoading(false));
  }, []);
  const metrics: [string, keyof Summary, string][] = [
    ["Root-cause accuracy", "accuracy", "%"],
    ["Task completion", "completion_rate", "%"],
    ["Evidence validity", "evidence_validity", "%"],
    ["Unsupported claims", "unsupported_claim_rate", "%"],
    ["Contradiction recall", "contradiction_detection", "%"],
    ["Abstention accuracy", "abstention_accuracy", "%"],
    ["P50 latency", "p50_ms", " ms"],
    ["P95 latency", "p95_ms", " ms"],
    ["Tokens / run", "mean_tokens", ""],
    ["Cost / run", "mean_cost_usd", " USD"],
    ["Tool calls / run", "mean_tool_calls", ""],
    ["Failure rate", "failure_rate", "%"],
  ];
  return (
    <>
      <div className="pageHead">
        <div>
          <h1>Benchmarks</h1>
          <p>
            Compare recorded investigation outcomes across orchestration modes.
          </p>
        </div>
      </div>
      <section className="panel">
        <div className="panelHead">
          <div>
            <h2>Mode comparison</h2>
          </div>
        </div>
        {error ? (
          <p className="error">{error}</p>
        ) : rows.length ? (
          <div className="tableWrap">
            <table>
              <thead>
                <tr>
                  <th>Metric</th>
                  {rows.map((r) => (
                    <th key={r.mode + r.model}>
                      {human(r.mode)}
                      <small>
                        {r.mock ? "Mock" : r.model} · n={r.n}
                      </small>
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {metrics.map(([label, k, unit]) => (
                  <tr key={k}>
                    <td>{label}</td>
                    {rows.map((r) => (
                      <td key={r.mode + r.model}>
                        {r[k] == null
                          ? "Unavailable"
                          : fmt(Number(r[k]) * (unit === "%" ? 100 : 1)) + unit}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <Empty
            title={
              loading ? "Loading measurements…" : "No benchmark results yet"
            }
            detail="Run the benchmark CLI to record a comparison on the seeded scenarios."
          />
        )}
      </section>
    </>
  );
}
