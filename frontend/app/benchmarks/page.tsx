"use client";
import { useEffect, useState } from "react";
import { Maximize2 } from "lucide-react";
import { api, human, fmt, type Summary } from "@/lib/api";
import { Empty, Group, PageHeader } from "@/components/common";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";

type Metric = [label: string, key: keyof Summary, unit: string];

const metrics: Metric[] = [
  ["Root-cause accuracy", "accuracy", "%"],
  ["Task completion", "completion_rate", "%"],
  ["Evidence validity", "evidence_validity", "%"],
  ["Unsupported claims", "unsupported_claim_rate", "%"],
  ["Contradiction recall", "contradiction_detection", "%"],
  ["Abstention accuracy", "abstention_accuracy", "%"],
  ["P50 latency", "p50_ms", " ms"],
  ["P95 latency", "p95_ms", " ms"],
  ["Tokens per run", "mean_tokens", ""],
  ["Cost per run", "mean_cost_usd", " USD"],
  ["Tool calls per run", "mean_tool_calls", ""],
  ["Failure rate", "failure_rate", "%"],
];

/** The four metrics that separate the modes; each gets its own scale. */
const charted: { label: string; key: keyof Summary; unit: string; better: string }[] = [
  { label: "Root-cause accuracy", key: "accuracy", unit: "%", better: "Higher is better" },
  { label: "Median latency (P50)", key: "p50_ms", unit: " ms", better: "Lower is better" },
  { label: "Tail latency (P95)", key: "p95_ms", unit: " ms", better: "Lower is better" },
  { label: "Tool calls per run", key: "mean_tool_calls", unit: "", better: "Lower is cheaper" },
];

const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
const modeName = (r: Summary) => cap(human(r.mode));
const scale = (unit: string) => (unit === "%" ? 100 : 1);
const show = (v: unknown, unit: string) =>
  v == null ? "Unavailable" : fmt(Number(v) * scale(unit)) + unit;

/**
 * One single-series bar chart per metric (small multiples, never a shared axis).
 * Label above each bar so narrow tiles spend their width on the bar itself.
 */
function ModeChart({
  rows,
  label,
  metric,
  unit,
  better,
}: {
  rows: Summary[];
  label: string;
  metric: keyof Summary;
  unit: string;
  better: string;
}) {
  const data = rows
    .filter((r) => r[metric] != null)
    .map((r) => ({ mode: modeName(r), n: r.n, value: Number(r[metric]) * scale(unit) }));
  const max = Math.max(...data.map((d) => d.value), 0) || 1;
  return (
    <figure className="grid content-start gap-4 px-5 py-5">
      <figcaption>
        <p className="text-[15px] font-semibold">{label}</p>
        <p className="text-[13px] text-muted-foreground">{better}</p>
      </figcaption>
      {data.length ? (
        <ul className="grid gap-3">
          {data.map((d) => (
            <li key={d.mode}>
              <Tooltip>
                <TooltipTrigger asChild>
                  <div className="grid gap-1.5" tabIndex={0}>
                    <span className="flex items-baseline justify-between gap-3 text-[13px]">
                      <span className="text-muted-foreground">{d.mode}</span>
                      <span className="font-medium tabular">{fmt(d.value) + unit}</span>
                    </span>
                    <span className="h-2 rounded-r-[4px] bg-muted">
                      <span
                        className="block h-full rounded-r-[4px] bg-signal"
                        style={{ width: `${Math.max(2, (d.value / max) * 100)}%` }}
                      />
                    </span>
                  </div>
                </TooltipTrigger>
                <TooltipContent>
                  {d.mode}: {fmt(d.value) + unit} across {d.n} runs
                </TooltipContent>
              </Tooltip>
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-[14px] text-muted-foreground">Not recorded for these runs.</p>
      )}
    </figure>
  );
}

function MetricsTable({ rows, wrap = false }: { rows: Summary[]; wrap?: boolean }) {
  return (
    <Table className={wrap ? "[&_td]:whitespace-normal [&_th]:whitespace-normal" : undefined}>
      <TableHeader>
        <TableRow>
          <TableHead className="pl-5 text-[13px]">Metric</TableHead>
          {rows.map((r) => (
            <TableHead key={r.mode + r.model} className="h-auto py-2.5 text-[13px]">
              {modeName(r)}
              <span className="block font-normal text-muted-foreground">
                {r.mock ? "Offline" : r.model} · {r.n} runs
              </span>
            </TableHead>
          ))}
        </TableRow>
      </TableHeader>
      <TableBody>
        {metrics.map(([label, k, unit]) => (
          <TableRow key={k}>
            <TableCell className="pl-5">{label}</TableCell>
            {rows.map((r) => (
              <TableCell
                key={r.mode + r.model}
                className={r[k] == null ? "text-muted-foreground" : "tabular"}
              >
                {show(r[k], unit)}
              </TableCell>
            ))}
          </TableRow>
        ))}
      </TableBody>
    </Table>
  );
}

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
  const offline = rows.length > 0 && rows.every((r) => r.mock);
  return (
    <>
      <PageHeader
        title="Benchmarks"
        detail="How the three orchestration modes compare on the seeded scenarios."
      />
      {error ? (
        <p className="text-destructive" role="alert">
          {error}
        </p>
      ) : rows.length ? (
        <div className="grid gap-8">
          {offline && (
            <p className="max-w-3xl text-[14px] text-muted-foreground">
              These are offline deterministic runs. They exercise the whole pipeline but do not
              measure a live model&apos;s diagnostic accuracy.
            </p>
          )}
          <Group title="At a glance">
            <div className="grid divide-border lg:grid-cols-2 lg:divide-x lg:[&>*:nth-child(-n+2)]:border-b max-lg:[&>*:not(:last-child)]:border-b">
              {charted.map((c) => (
                <ModeChart
                  key={c.key}
                  rows={rows}
                  label={c.label}
                  metric={c.key}
                  unit={c.unit}
                  better={c.better}
                />
              ))}
            </div>
          </Group>
          <Group
            title="All metrics"
            action={
              <Dialog>
                <DialogTrigger asChild>
                  <Button variant="ghost" size="sm" className="rounded-full text-primary">
                    <Maximize2 />
                    Expand
                  </Button>
                </DialogTrigger>
                <DialogContent className="max-h-[88dvh] overflow-auto rounded-2xl border-0 sm:max-w-5xl">
                  <DialogHeader>
                    <DialogTitle className="text-[20px] font-semibold">All metrics</DialogTitle>
                    <DialogDescription>
                      Every recorded measure for each orchestration mode.
                    </DialogDescription>
                  </DialogHeader>
                  <MetricsTable rows={rows} />
                </DialogContent>
              </Dialog>
            }
          >
            <MetricsTable rows={rows} wrap />
          </Group>
        </div>
      ) : (
        <Group>
          <Empty
            title={loading ? "Loading measurements…" : "No benchmark results yet"}
            detail="Run the benchmark CLI to record a comparison on the seeded scenarios."
          />
        </Group>
      )}
    </>
  );
}
