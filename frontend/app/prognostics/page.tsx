"use client";
import { useEffect, useState } from "react";
import {
  CartesianGrid,
  Line,
  LineChart,
  ReferenceArea,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import Link from "next/link";
import { Calculator, Download } from "lucide-react";
import { api } from "@/lib/api";
import {
  ChoiceSelect,
  Group,
  PageHeader,
  Segmented,
} from "@/components/common";
import { Button } from "@/components/ui/button";
import { Slider } from "@/components/ui/slider";

type Mode = "fleet" | "adaptive";
interface Metrics {
  mae: number;
  rmse: number;
  covered: number;
  forecast_mae: number;
  persistence_mae: number;
  forecast_count: number;
  horizon: number;
}
interface Estimate {
  engine: number;
  count: number;
  cycle: number;
  available: number;
  mode: Mode;
  first: number;
  minimum: number;
  neighbors: number;
  remaining: number;
  lower: number;
  upper: number;
  observed: number[];
  forecast: number[];
  correction: number;
  validation: Record<Mode, Metrics> & { age_mae: number; count: number };
}
const modes = [
  { value: "adaptive", label: "Adaptive" },
  { value: "fleet", label: "Fleet" },
];

function series(r: Estimate) {
  return [...r.observed, ...r.forecast].map((value, index) => {
    const cycle = index + r.first;
    return {
      cycle,
      observed: cycle <= r.cycle ? value : null,
      forecast: cycle >= r.cycle ? value : null,
    };
  });
}

function download(r: Estimate) {
  const csv = [
    "engine,calibration,as_of,remaining_cycles,lower,upper,cycle,observed_index,forecast_index",
    ...series(r).map((p) =>
      [
        r.engine,
        r.mode,
        r.cycle,
        r.remaining,
        r.lower,
        r.upper,
        p.cycle,
        p.observed,
        p.forecast,
      ].join(","),
    ),
  ].join("\n");
  const url = URL.createObjectURL(new Blob([csv], { type: "text/csv" }));
  const link = Object.assign(document.createElement("a"), {
    href: url,
    download: `FD001_engine_${r.engine}_cycle_${r.cycle}_${r.mode}.csv`,
  });
  link.click();
  URL.revokeObjectURL(url);
}

function Validation({ report: r }: { report: Estimate }) {
  const v = r.validation,
    m = v[r.mode];
  const methods = [
    ["Age only", v.age_mae],
    ["Fleet", v.fleet.mae],
    ["Adaptive", v.adaptive.mae],
  ] as const;
  return (
    <Group title="Forecast validation">
      <div className="grid gap-6 p-5 sm:p-6 lg:grid-cols-2 lg:gap-10">
        <div>
          <h3 className="font-semibold">
            Mean absolute error in remaining life
          </h3>
          <p className="mt-1 text-[13px] text-muted-foreground">
            Final observation for each of {v.count} simulated test engines
          </p>
          <div className="mt-5 grid gap-3">
            {methods.map(([name, value]) => (
              <div key={name} className="flex items-center gap-3 text-[13px]">
                <span className="w-16">{name}</span>
                <div className="min-w-0 flex-1 overflow-hidden rounded-full bg-muted">
                  <div
                    className={
                      name.toLowerCase() === r.mode
                        ? "h-2 rounded-full bg-primary"
                        : "h-2 rounded-full bg-muted-foreground/60"
                    }
                    style={{
                      width:
                        (100 * value) / Math.max(...methods.map((m) => m[1])) +
                        "%",
                    }}
                  />
                </div>
                <span className="w-24 text-right tabular">
                  {value.toFixed(2)} cycles
                </span>
              </div>
            ))}
          </div>
        </div>
        <div className="grid content-start gap-3 text-sm leading-relaxed">
          <h3 className="text-base font-semibold">
            {r.mode === "adaptive" ? "Adaptive" : "Fleet"} calibration
          </h3>
          <p>
            The prediction range contained the true remaining life for{" "}
            <b className="font-semibold">
              {m.covered} of {v.count} engines
            </b>
            . The target was 80%. Coverage can change at earlier cycles.
          </p>
          <p>
            Across {m.forecast_count} eligible histories, the index forecast{" "}
            {m.horizon} cycles ahead missed by {m.forecast_mae.toFixed(2)}{" "}
            points on average. Keeping the last value unchanged missed by{" "}
            {m.persistence_mae.toFixed(2)}.
          </p>
        </div>
      </div>
    </Group>
  );
}

function Projection({
  report: r,
  position,
  move,
}: {
  report: Estimate;
  position: number;
  move: (n: number) => void;
}) {
  const terminal = r.cycle + r.remaining;
  const current = r.observed.at(-1)!;
  const horizon = Math.min(10, r.remaining);
  const values = [...r.observed, ...r.forecast];
  const low = 25 * Math.floor(Math.min(0, ...values) / 25);
  const high = 25 * Math.ceil(Math.max(100, ...values) / 25);
  const ticks = Array.from(
    { length: 1 + (high - low) / 25 },
    (_, i) => low + i * 25,
  );
  return (
    <Group>
      <div className="grid min-w-0 gap-5 p-5 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-xl font-semibold tracking-tight">
            Degradation index
          </h2>
          <div className="flex gap-4 text-[13px]">
            <span className="flex items-center gap-2">
              <i className="size-2 rounded-full bg-foreground" />
              Observed
            </span>
            <span className="flex items-center gap-2">
              <i className="size-2 rounded-full bg-primary" />
              Forecast
            </span>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-x-8 gap-y-3">
          {[
            [r.cycle, current],
            [r.cycle + horizon, r.forecast[horizon - 1]],
          ].map(([n, value]) => (
            <div key={n}>
              <p className="text-[13px] text-muted-foreground">
                {n === r.cycle ? "Observed" : "Predicted"} at cycle {n}
              </p>
              <span className="text-[28px] font-semibold tracking-tight tabular">
                {value.toFixed(1)}
              </span>
              <span className="ml-1 text-[13px] text-muted-foreground">
                points
              </span>
            </div>
          ))}
        </div>
        <div
          className="h-64 min-w-0 text-[12px]"
          role="img"
          aria-label={`Index at cycle ${r.cycle} is ${current.toFixed(1)} points. Projection ends at cycle ${terminal}. Values are available in the CSV.`}
        >
          <ResponsiveContainer width="100%" height="100%">
            <LineChart
              data={series(r)}
              margin={{ left: 0, right: 16, top: 10, bottom: 0 }}
            >
              <CartesianGrid vertical={false} stroke="var(--border)" />
              <XAxis
                type="number"
                dataKey="cycle"
                domain={["dataMin", "dataMax"]}
                axisLine={false}
                tickLine={false}
                tickMargin={8}
                minTickGap={20}
                allowDecimals={false}
              />
              <YAxis
                width={40}
                axisLine={false}
                tickLine={false}
                ticks={ticks}
                domain={[low, high]}
              />
              <ReferenceArea
                x1={r.cycle}
                x2={terminal}
                fill="var(--primary)"
                fillOpacity={0.07}
              />
              <ReferenceLine
                x={r.cycle}
                stroke="var(--primary)"
                strokeOpacity={0.65}
              />
              <Tooltip
                labelFormatter={(v) => "Cycle " + v}
                contentStyle={{
                  background: "var(--card)",
                  borderColor: "var(--border)",
                  borderRadius: 12,
                }}
              />
              <Line
                dataKey="observed"
                name="Observed"
                stroke="var(--foreground)"
                dot={false}
                strokeWidth={2}
                isAnimationActive={false}
              />
              <Line
                dataKey="forecast"
                name="Forecast"
                stroke="var(--primary)"
                dot={false}
                strokeWidth={2.5}
                isAnimationActive={false}
              />
            </LineChart>
          </ResponsiveContainer>
        </div>
        <p className="-mt-3 text-center text-xs text-muted-foreground">
          Operating cycle
        </p>
        <div className="grid gap-3 border-t pt-4">
          <div className="flex items-center justify-between gap-2">
            <span className="text-sm font-medium tabular">
              Observe through cycle {position} of {r.available}
            </span>
            <Button
              size="sm"
              variant="ghost"
              disabled={position === r.available}
              onClick={() => move(r.available)}
            >
              Latest
            </Button>
          </div>
          <Slider
            min={r.minimum}
            max={r.available}
            step={1}
            value={[position]}
            onValueChange={([n]) => move(n)}
            thumbProps={{ "aria-label": "Observation cycle" }}
          />
          <p className="text-[13px] text-muted-foreground">
            Move back in time to recompute the forecast using only earlier
            readings.
          </p>
        </div>
      </div>
    </Group>
  );
}

export default function Page() {
  const [engine, setEngine] = useState(24);
  const [mode, setMode] = useState<Mode>("adaptive");
  const [cycle, setCycle] = useState<number | null>(null);
  const [report, setReport] = useState<Estimate | null>(null);
  const [error, setError] = useState("");
  const [retry, setRetry] = useState(0);
  useEffect(() => {
    const controller = new AbortController();
    setError("");
    const timer = setTimeout(
      () => {
        api<Estimate>(
          `/prognostics/${engine}?mode=${mode}` +
            (cycle === null ? "" : "&cycle=" + cycle),
          { signal: controller.signal },
        )
          .then((result) => {
            if (!controller.signal.aborted) setReport(result);
          })
          .catch((e) => {
            if (!controller.signal.aborted) setError(e.message);
          });
      },
      cycle === null ? 0 : 75,
    );
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [engine, mode, cycle, retry]);
  const r = report?.engine === engine ? report : null;
  const busy = !r || r.mode !== mode || r.cycle !== (cycle ?? r.available);
  return (
    <>
      <PageHeader
        title="Prognostics"
        detail="NASA FD001 · Simulated turbofan engines · Compressor degradation"
      >
        <div className="flex flex-wrap items-center gap-3">
          <ChoiceSelect
            label="Engine"
            className="w-36"
            value={String(engine)}
            onChange={(v) => {
              setEngine(Number(v));
              setCycle(null);
            }}
            options={Array.from({ length: report?.count ?? 100 }, (_, i) => ({
              label: "Engine " + String(i + 1).padStart(3, "0"),
              value: String(i + 1),
            }))}
          />
          <Segmented
            label="Engine calibration"
            value={mode}
            options={modes}
            onChange={(v) => setMode(v as Mode)}
          />
        </div>
      </PageHeader>
      {error ? (
        <div role="alert">
          {error} <Button onClick={() => setRetry((n) => n + 1)}>Retry</Button>
        </div>
      ) : !r ? (
        <p role="status">Loading engine history…</p>
      ) : (
        <div className="grid min-w-0 gap-8" aria-busy={busy}>
          <div className="grid min-w-0 gap-6 xl:grid-cols-[minmax(0,1fr)_320px]">
            <div className="order-2 min-w-0 xl:order-1">
              <Projection
                report={r}
                position={cycle ?? r.available}
                move={setCycle}
              />
            </div>
            <div className="order-1 min-w-0 xl:order-2">
              <Group>
                <div className="grid gap-5 p-5 sm:p-6">
                  <div aria-live="polite">
                    <h2 className="text-[17px] font-semibold">
                      Remaining useful life
                    </h2>
                    <p className="flex items-baseline gap-2">
                      <strong className="text-[56px] leading-tight tracking-tight tabular">
                        {r.remaining}
                      </strong>
                      <span className="text-lg text-muted-foreground">
                        cycles
                      </span>
                    </p>
                    <p className="text-[15px] font-medium text-primary tabular">
                      Estimated range {r.lower} to {r.upper} cycles
                    </p>
                    <p className="mt-2 text-sm text-muted-foreground">
                      {busy
                        ? "Updating forecast…"
                        : `Predicted end of life at cycle ${r.cycle + r.remaining}.`}
                    </p>
                  </div>
                  {!busy && (
                    <Button asChild className="rounded-full">
                      <Link href={`/planning?kind=engine&engine=${r.engine}&cycle=${r.cycle}&mode=${r.mode}`}>
                        <Calculator />
                        Compare maintenance costs
                      </Link>
                    </Button>
                  )}
                  <Button
                    variant="outline"
                    className="rounded-full"
                    disabled={busy}
                    onClick={() => download(r)}
                  >
                    <Download />
                    Export forecast
                  </Button>
                  <div className="grid gap-2 border-t pt-4 text-sm leading-relaxed">
                    <h3 className="font-semibold">How the estimate works</h3>
                    <p>
                      {r.mode === "adaptive"
                        ? `Based on the first ${r.first} cycles, the model shifts this engine’s index ${r.correction < 0 ? "up" : "down"} by ${Math.abs(r.correction).toFixed(1)} points. The adjustment stays fixed as wear develops.`
                        : "Fleet calibration uses the same reference for every engine."}
                    </p>
                    <p>
                      The estimate uses the median remaining life of{" "}
                      {r.neighbors} similar training engines.
                    </p>
                  </div>
                  <p className="text-[13px] leading-relaxed text-muted-foreground">
                    The index combines ten sensors. Zero represents typical
                    early operation and 100 represents typical wear near
                    failure. It can extend beyond both values.
                  </p>
                </div>
              </Group>
            </div>
          </div>
          <Validation report={r} />
          <p className="text-[13px] leading-relaxed text-muted-foreground">
            Based on{" "}
            <a
              className="text-primary underline"
              href="https://doi.org/10.5281/zenodo.15346912"
            >
              NASA Ames simulated engine data
            </a>
            . Estimates apply only to this experiment. Hydraulic cycles and
            imported equipment readings have no verified lifetime history.
          </p>
        </div>
      )}
    </>
  );
}
