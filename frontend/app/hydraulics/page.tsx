"use client";
import { Suspense, useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { ChevronLeft, ChevronRight } from "lucide-react";
import {
  CartesianGrid,
  Line,
  LineChart,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { api } from "@/lib/api";
import { Group, PageHeader, Pill, Segmented } from "@/components/common";
import { InvestigateWindow } from "@/components/investigate-window";
import { Button } from "@/components/ui/button";

type Score = { tp: number; fp: number; fn: number; tn: number };
type Trial = {
  cycle: number;
  count: number;
  analysis: {
    points: {
      second: number;
      flow: number;
      pressure: number;
      expected: number;
      residual: number;
    }[];
    mean_flow: number;
    mean_expected: number;
    mean_residual: number;
    low_flow: boolean;
    model: {
      temperature?: number;
      adjustment?: number;
      local_count?: number;
      intercept: number;
      loss_per_bar: number;
      reference_cycles: number;
      lower_limit: number;
    };
  };
  validation: {
    dimension: "cooler" | "accumulator";
    setting: number;
    skipped: number;
    scores: { residual: Score; flow: Score; adaptive?: Score };
  }[];
};

function Validation({
  rows,
  adaptive,
}: {
  rows: Trial["validation"];
  adaptive: boolean;
}) {
  const [dimension, setDimension] = useState(
    adaptive ? "accumulator" : "cooler",
  );
  const folds = rows.filter((row) => row.dimension === dimension);
  const cooler = dimension === "cooler";
  const showAdaptive = adaptive && !cooler;
  const adaptiveScores = folds.map((row) => row.scores.adaptive);
  const alarms = (method: "flow" | "residual") =>
    folds.reduce((sum, row) => sum + row.scores[method].fp, 0);
  const negative = folds.reduce(
    (sum, row) => sum + row.scores.residual.fp + row.scores.residual.tn,
    0,
  );
  return (
    <Group title="Validation">
      <div className="grid gap-4 p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h3 className="font-medium">
            {showAdaptive ? "Adaptive" : "Fixed"} pump leakage screening
          </h3>
          <Segmented
            label="Setting excluded from calibration"
            value={dimension}
            onChange={setDimension}
            options={[
              { value: "cooler", label: "Cooler" },
              { value: "accumulator", label: "Accumulator" },
            ]}
          />
        </div>
        <div className="overflow-auto">
          <table className="w-full text-right text-[13px] tabular">
            <thead className="text-muted-foreground">
              <tr>
                {[
                  cooler ? "Cooler" : "Pressure",
                  "Detected",
                  "False alarms",
                  "Excluded",
                ].map((label) => (
                  <th key={label} className="pb-2 font-medium first:text-left">
                    {label}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {folds.map((row) => {
                const s =
                  (showAdaptive && row.scores.adaptive) || row.scores.residual;
                return (
                  <tr key={row.setting} className="border-t">
                    <th className="py-3 text-left font-medium">
                      {row.setting}
                      {cooler ? "%" : " bar"}
                    </th>
                    <td>
                      {s.tp} of {s.tp + s.fn}
                    </td>
                    <td className={s.fp ? "font-medium text-warning-text" : ""}>
                      {s.fp} of {s.fp + s.tn}
                    </td>
                    <td>{row.skipped}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        <p className="text-sm leading-relaxed">
          {showAdaptive && (
            <>
              Adaptive calibration raised{" "}
              {adaptiveScores.reduce((n, s) => n + (s?.fp ?? 0), 0)} false
              alarms and missed{" "}
              {adaptiveScores.reduce((n, s) => n + (s?.fn ?? 0), 0)} leakage
              case.{" "}
            </>
          )}
          The fixed pressure model raised {alarms("residual")} false alarms
          across {negative} cycles without leakage. A simple flow alarm raised{" "}
          {alarms("flow")}.{" "}
          {cooler
            ? "At 3% cooling, every eligible cycle without leakage triggered a false alarm."
            : "Here calibration includes all three cooling conditions. The fixed model detected all eligible leakage cases. These are exploratory results."}
        </p>
        <p className="text-[13px] leading-relaxed text-muted-foreground">
          Each row tests the pressure model with one{" "}
          {cooler ? "cooler setting" : "accumulator pressure"} left out of
          calibration. Only stable cycles qualify. A pressure interval above 175
          bar excludes the cycle. These scores cover the detector on one rig.
          Agent accuracy on these readings remains unknown.
        </p>
      </div>
    </Group>
  );
}

function Explorer({
  trial,
  onChange,
}: {
  trial: Trial;
  onChange: (v: string) => void;
}) {
  const [view, setView] = useState("flow");
  const a = trial.analysis;
  const adaptive = a.model.local_count != null;
  const residual = view === "residual";
  return (
    <div className="grid min-w-0 gap-8">
      <div className="grid min-w-0 items-start gap-6 xl:grid-cols-[minmax(0,1fr)_310px]">
        <Group>
          <div className="grid min-w-0 gap-5 p-5 sm:p-6">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h2 className="text-[20px] font-semibold tracking-tight">
                Pump flow
              </h2>
              <Segmented
                label="Flow chart"
                value={view}
                onChange={setView}
                options={[
                  { value: "flow", label: "Comparison" },
                  { value: "residual", label: "Residual" },
                ]}
              />
            </div>
            <div className="flex flex-wrap gap-x-8 gap-y-3">
              {(
                [
                  ["Measured", a.mean_flow],
                  ["Expected", a.mean_expected],
                  ["Residual", a.mean_residual],
                ] as const
              ).map(([label, value]) => (
                <div key={label}>
                  <p className="text-[13px] text-muted-foreground">
                    Mean {label.toLowerCase()}
                  </p>
                  <span className="text-[26px] font-semibold tracking-tight tabular">
                    {value.toFixed(3)}
                  </span>
                  <span className="ml-1 text-[12px] text-muted-foreground">
                    L/min
                  </span>
                </div>
              ))}
            </div>
            <div className="flex flex-wrap items-center gap-5 text-[13px]">
              <span className="flex items-center gap-2">
                <i className="size-2 rounded-full bg-primary" />
                {residual ? "Residual" : "Measured"}
              </span>
              <span className="flex items-center gap-2">
                <i className="h-0.5 w-4 bg-muted-foreground" />
                {residual ? "Zero difference" : "Expected"}
              </span>
            </div>
            <div
              className="h-56 min-w-0 text-[12px]"
              role="img"
              aria-label="Flow in litres per minute by interval start. Exact values follow."
            >
              <ResponsiveContainer width="100%" height="100%">
                <LineChart
                  data={a.points}
                  margin={{ top: 8, right: 18, bottom: 0, left: 0 }}
                >
                  <CartesianGrid vertical={false} stroke="var(--border)" />
                  <XAxis
                    dataKey="second"
                    unit=" s"
                    tickLine={false}
                    axisLine={false}
                    tickMargin={8}
                  />
                  <YAxis
                    width={48}
                    domain={["auto", "auto"]}
                    tickLine={false}
                    axisLine={false}
                    tickFormatter={(v) => Number(v).toFixed(2)}
                  />
                  <Tooltip
                    labelFormatter={(v) => "From " + v + " s"}
                    contentStyle={{
                      background: "var(--card)",
                      borderColor: "var(--border)",
                      borderRadius: 12,
                    }}
                  />
                  {residual ? (
                    <ReferenceLine
                      y={0}
                      ifOverflow="extendDomain"
                      stroke="var(--muted-foreground)"
                    />
                  ) : (
                    <Line
                      dataKey="expected"
                      name="Expected"
                      unit=" L/min"
                      stroke="var(--muted-foreground)"
                      strokeWidth={2}
                      dot={false}
                      isAnimationActive={false}
                    />
                  )}
                  <Line
                    dataKey={view}
                    name={residual ? "Residual" : "Measured"}
                    unit=" L/min"
                    stroke="var(--primary)"
                    strokeWidth={2.5}
                    dot={{ fill: "var(--primary)", r: 3 }}
                    isAnimationActive={false}
                  />
                </LineChart>
              </ResponsiveContainer>
            </div>
            <details>
              <summary className="cursor-pointer text-sm text-primary">
                Inspect interval readings
              </summary>
              <div className="overflow-auto">
                <table className="mt-3 w-full text-right text-[13px] tabular">
                  <caption className="mb-2 text-left text-muted-foreground">
                    Six second means · Pressure in bar · Flow in L/min
                  </caption>
                  <thead>
                    <tr>
                      {[
                        "Start",
                        "Pressure",
                        "Flow",
                        "Expected",
                        "Residual",
                      ].map((s) => (
                        <th
                          key={s}
                          className="py-2 font-medium first:text-left"
                        >
                          {s}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {a.points.map((p) => (
                      <tr key={p.second} className="border-t">
                        <td className="py-2 text-left">{p.second} s</td>
                        {[p.pressure, p.flow, p.expected, p.residual].map(
                          (v, i) => (
                            <td key={i}>{v.toFixed(3)}</td>
                          ),
                        )}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </details>
          </div>
        </Group>
        <Group>
          <div className="grid gap-4 p-5">
            <Segmented
              label="Pump calibration"
              value={adaptive ? "adaptive" : "fixed"}
              onChange={onChange}
              options={[
                { value: "fixed", label: "Fixed" },
                { value: "adaptive", label: "Adaptive" },
              ]}
            />
            <Pill tone={a.low_flow ? "warn" : "neutral"}>
              {a.low_flow ? "Flow below reference" : "No flow alarm"}
            </Pill>
            <h2 className="text-[22px] font-semibold leading-tight tracking-tight">
              {Math.abs(a.mean_residual).toFixed(3)} L/min{" "}
              {a.mean_residual < 0 ? "below" : "above"} expected
            </h2>
            <p className="text-[14px] leading-relaxed">
              {a.low_flow
                ? "Internal leakage is one possibility. Valve behaviour and cooling conditions can also affect flow."
                : "The mean deficit stays within the reference. This check covers pump flow only."}
            </p>
            <InvestigateWindow input={{ cycle: trial.cycle, adaptive }} />
            <hr />
            <div className="grid gap-2 text-[13px] leading-relaxed text-muted-foreground">
              <h3 className="font-medium text-foreground">
                How the model works
              </h3>
              <p>
                Expected flow starts at {a.model.intercept.toFixed(3)} L/min and
                drops by {a.model.loss_per_bar.toFixed(5)} L/min per bar.
                Residual is measured flow minus expected flow.
              </p>
              {adaptive ? (
                <p>
                  At {a.model.temperature?.toFixed(2)} °C, the model uses{" "}
                  {a.model.local_count} reference cycles within 2 °C. The local
                  adjustment is {a.model.adjustment?.toFixed(3)} L/min.
                  Calibration excludes the current accumulator setting.
                </p>
              ) : (
                <p>
                  The reference uses {a.model.reference_cycles} cycles from
                  other cooler settings.
                </p>
              )}
              <p>
                A mean deficit above {Math.abs(a.model.lower_limit).toFixed(3)}{" "}
                L/min triggers an alarm.
              </p>
            </div>
          </div>
        </Group>
      </div>
      <Validation rows={trial.validation} adaptive={adaptive} />
      <p className="text-[13px] leading-relaxed text-muted-foreground">
        Adapted from{" "}
        <a
          className="text-primary underline"
          href="https://doi.org/10.24432/C5CW21"
        >
          Condition monitoring of hydraulic systems
        </a>{" "}
        by Helwig, Pignanelli and Schütze, ZeMA, via UCI under{" "}
        <a
          className="text-primary underline"
          href="https://creativecommons.org/licenses/by/4.0/"
        >
          CC BY 4.0
        </a>
        . Each case contains five interval averages from one minute of
        experimental readings. Case order is shuffled.
      </p>
    </div>
  );
}

function Lab() {
  const params = useSearchParams(),
    router = useRouter();
  const adaptive = params.get("adaptive") === "true";
  const cycle = Number(params.get("cycle") ?? 1);
  const [trial, setTrial] = useState<Trial | null>(null);
  const [error, setError] = useState("");
  useEffect(() => {
    let current = true;
    setError("");
    api<Trial>("/hydraulics/" + cycle + "?adaptive=" + adaptive)
      .then((t) => {
        if (current) setTrial(t);
      })
      .catch((e) => {
        if (current) setError(e.message);
      });
    return () => {
      current = false;
    };
  }, [cycle, adaptive]);
  const select = (n: number, local = adaptive) =>
    router.replace("/hydraulics?cycle=" + n + (local ? "&adaptive=true" : ""), {
      scroll: false,
    });
  return (
    <>
      <PageHeader
        title="Hydraulic lab"
        detail="ZeMA test rig · Experimental readings · Blind pump assessment"
      >
        {trial && (
          <div className="flex items-center gap-3">
            <Button
              size="icon-sm"
              variant="outline"
              aria-label="Previous cycle"
              disabled={cycle <= 1}
              onClick={() => select(cycle - 1)}
            >
              <ChevronLeft />
            </Button>
            <form
              key={cycle}
              onSubmit={(e) => {
                e.preventDefault();
                select(Number(new FormData(e.currentTarget).get("cycle")));
              }}
              className="flex items-center gap-2 text-sm"
            >
              <label htmlFor="cycle">Cycle</label>
              <input
                id="cycle"
                name="cycle"
                className="w-16 rounded-lg border bg-card px-2 py-1 text-center tabular"
                type="number"
                min={1}
                max={trial.count}
                required
                defaultValue={cycle}
              />
              <span className="text-muted-foreground">of {trial.count}</span>
              <Button size="sm" variant="outline">
                Go
              </Button>
            </form>
            <Button
              size="icon-sm"
              variant="outline"
              aria-label="Next cycle"
              disabled={cycle >= trial.count}
              onClick={() => select(cycle + 1)}
            >
              <ChevronRight />
            </Button>
          </div>
        )}
      </PageHeader>
      {error ? (
        <div role="alert">
          {error} <Button onClick={() => select(1)}>Open first cycle</Button>
        </div>
      ) : trial?.cycle === cycle &&
        Boolean(trial.analysis.model.local_count) === adaptive ? (
        <Explorer
          trial={trial}
          onChange={(v) => select(cycle, v === "adaptive")}
        />
      ) : (
        <p role="status">Loading measurements…</p>
      )}
    </>
  );
}

export default function Page() {
  return (
    <Suspense>
      <Lab />
    </Suspense>
  );
}
