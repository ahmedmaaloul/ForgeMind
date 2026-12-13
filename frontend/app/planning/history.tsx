import { useEffect, useState } from "react";
import { Download } from "lucide-react";
import { api, fmt } from "@/lib/api";
import { Group, Pill, Segmented } from "@/components/common";
import { Button } from "@/components/ui/button";
import {
  exportEvidence,
  type History,
  type Method,
  type Metric,
  type Scope,
} from "./history-model";
function format(value: number) {
  return (value > 0 && value < 0.01 ? "< 0.01" : fmt(value)) + " h";
}
function Result({
  metric: m,
  method,
  name,
}: {
  metric: Metric;
  method: Method;
  name: string;
}) {
  const model = m.models?.[method];
  const baseline = m.models?.last;
  const width = Math.max(m.total ?? 0, model?.projected_total ?? 0, 1e-8);
  return (
    <Group>
      <div className="grid gap-4 p-5 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-lg font-semibold">{name}</h3>
          <Pill tone="neutral">
            {m.training} prior · {m.tested} test
          </Pill>
        </div>
        {model && baseline ? (
          <>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <p className="text-[13px] text-muted-foreground">
                  Estimate per stop
                </p>
                <p className="text-2xl font-semibold tabular">
                  {format(model.estimate)}
                </p>
              </div>
              <div>
                <p className="text-[13px] text-muted-foreground">
                  Mean absolute error
                </p>
                <p className="text-2xl font-semibold tabular">
                  {model.mae === null ? "Untested" : format(model.mae)}
                </p>
              </div>
            </div>
            {m.total !== null &&
              model.projected_total !== null &&
              baseline.mae !== null && (
                <>
                  <div className="grid gap-3 border-t pt-4">
                    {(
                      [
                        [
                          "Estimated total",
                          model.projected_total,
                          "bg-primary",
                        ],
                        ["Recorded total", m.total, "bg-[#8794be]"],
                      ] as const
                    ).map(([text, value, color]) => (
                      <div key={text}>
                        <div className="mb-1.5 flex flex-wrap justify-between gap-1 text-[13px]">
                          <span>{text}</span>
                          <b className="font-medium tabular">{format(value)}</b>
                        </div>
                        <div className="overflow-hidden rounded bg-muted">
                          <div
                            className={"h-2.5 rounded " + color}
                            style={{ width: (100 * value) / width + "%" }}
                          />
                        </div>
                      </div>
                    ))}
                  </div>
                  <p className="text-[13px] leading-relaxed text-muted-foreground">
                    Using the last prior value of {format(baseline.estimate)}{" "}
                    gives an average absolute error of {format(baseline.mae)}.
                  </p>
                </>
              )}
          </>
        ) : (
          <p className="text-sm text-muted-foreground">
            At least three earlier observations are needed to estimate this
            value.
          </p>
        )}
      </div>
    </Group>
  );
}

function LargestErrors({
  history,
  scope,
  method,
}: {
  history: History;
  scope: Scope;
  method: Method;
}) {
  const rows = history.evidence
    .flatMap((r) => {
      if (r.partition !== "test" || (scope.asset && r.asset_id !== scope.asset))
        return [];

      const actual = r.hours;
      const estimate = scope.metrics[r.kind].models?.[method].estimate;
      if (estimate === undefined) return [];
      return [
        { ...r, actual, estimate, difference: Math.abs(actual - estimate) },
      ];
    })
    .sort((a, b) => b.difference - a.difference)
    .slice(0, 5);
  return (
    <Group title="Largest test errors">
      {rows.length ? (
        <div className="overflow-x-auto">
          <table className="w-full whitespace-nowrap text-right text-[13px] tabular">
            <thead className="text-muted-foreground">
              <tr>
                {[
                  "Record",
                  "Stop",
                  "Estimate",
                  "Recorded",
                  "Absolute error",
                ].map((t) => (
                  <th
                    key={t}
                    className="px-3 py-3 font-medium first:pl-5 first:text-left last:pr-5"
                  >
                    {t}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.order_id} className="border-t">
                  <th className="py-3 pl-5 text-left font-medium">
                    {r.order_id}
                    <span className="block font-normal text-muted-foreground">
                      {r.asset_id} · {r.stopped_at.slice(0, 10)}
                    </span>
                  </th>
                  <td className="px-3">
                    {r.kind === "forced_outage" ? "Forced outage" : "Planned"}
                  </td>
                  <td className="px-3">{format(r.estimate)}</td>
                  <td className="px-3">{format(r.actual)}</td>
                  <td className="pr-5 font-semibold">{format(r.difference)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <p className="p-5 text-sm text-muted-foreground">
          No test records with both an estimate and an observed value.
        </p>
      )}
    </Group>
  );
}

const modes = [
  { value: "median", label: "Median" },
  { value: "average", label: "Average" },
];

export default function HistoryView() {
  const [history, setHistory] = useState<History | null>(null);
  const [index, setIndex] = useState(0);
  const [method, setMethod] = useState<Method>("median");
  const [error, setError] = useState("");

  const [revision, retry] = useState(0);
  useEffect(() => {
    const controller = new AbortController();
    setError("");
    api<History>("/maintenance/kelmarsh", { signal: controller.signal })
      .then((result) => {
        if (!controller.signal.aborted) setHistory(result);
      })
      .catch(() => {
        if (!controller.signal.aborted)
          setError("Could not load the turbine records.");
      });
    return () => controller.abort();
  }, [revision]);
  const scope = history?.scopes[index];
  return (
    <div className="grid min-w-0 items-start gap-6 xl:grid-cols-[minmax(0,1fr)_322px]">
      <div className="grid min-w-0 gap-5">
        {error ? (
          <div role="alert" className="rounded-2xl bg-card p-5">
            {error}{" "}
            <Button variant="link" onClick={() => retry((v) => v + 1)}>
              Load field data
            </Button>
          </div>
        ) : !history || !scope ? (
          <p role="status">Checking maintenance history…</p>
        ) : (
          <>
            <Group>
              <div className="grid gap-5 p-5 sm:p-6">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <h2 className="text-xl font-semibold tracking-tight">
                      Kelmarsh wind farm
                    </h2>
                    <p className="mt-1 text-sm text-muted-foreground">
                      {history.scopes.length - 1} turbines · {history.first} to{" "}
                      {history.last} UTC
                    </p>
                  </div>
                  <Button
                    variant="outline"
                    className="rounded-full"
                    onClick={() => exportEvidence(history, scope, method)}
                  >
                    <Download />
                    Export evidence
                  </Button>
                </div>
                <div className="flex flex-wrap items-end gap-4 text-sm">
                  <label className="grid min-w-0 flex-1 gap-1">
                    Asset
                    <select
                      className="h-9 w-full min-w-32 rounded-lg bg-muted px-2"
                      value={index}
                      onChange={(e) => setIndex(Number(e.target.value))}
                    >
                      {history.scopes.map((s, i) => (
                        <option key={i} value={i}>
                          {s.asset ?? "All assets"}
                        </option>
                      ))}
                    </select>
                  </label>
                  <Segmented
                    label="Estimation method"
                    options={modes}
                    value={method}
                    onChange={(v) => setMethod(v as Method)}
                  />
                </div>
                <div className="flex flex-wrap gap-x-8 gap-y-3 border-t pt-4">
                  {(
                    [
                      ["Prior stops", scope.training],
                      ["Test stops", scope.tested],
                    ] as const
                  ).map(([text, value]) => (
                    <div key={text}>
                      <p className="text-[13px] text-muted-foreground">
                        {text}
                      </p>
                      <p className="text-2xl font-semibold tabular">{value}</p>
                    </div>
                  ))}
                </div>
                <p className="text-sm leading-relaxed text-muted-foreground">
                  The estimates use stops recorded in 2017. The test covers
                  2018. A forced outage can be brief and may require no repairs.
                  The logs contain no invoices.
                </p>
              </div>
            </Group>
            <div className="grid min-w-0 gap-5 sm:grid-cols-2 md:grid-cols-1 lg:grid-cols-2">
              <Result
                metric={scope.metrics.planned}
                method={method}
                name="Scheduled downtime"
              />
              <Result
                metric={scope.metrics.forced_outage}
                method={method}
                name="Forced outage"
              />
            </div>
            <LargestErrors history={history} scope={scope} method={method} />
          </>
        )}
      </div>
      <aside className="min-w-0">
        <Group title="How to read the test">
          <div className="grid gap-3 p-5 text-sm leading-relaxed">
            <p>
              Each estimate uses only stops of the same type completed before
              testing. The comparison uses the last available value from that
              period.
            </p>
            <p>
              Totals use the observed number of stops in 2018. This test
              measures errors in estimated duration. It cannot verify failure
              timing or savings.
            </p>
            <p>
              Source ·{" "}
              <a
                className="text-primary underline"
                href="https://doi.org/10.5281/zenodo.16807551"
              >
                Kelmarsh v4
              </a>{" "}
              by Charlie Plumley and Roberta Takeuchi, Cubico. Selected stop
              intervals under{" "}
              <a
                className="text-primary underline"
                href="https://creativecommons.org/licenses/by/4.0/"
              >
                CC BY 4.0
              </a>
              .
            </p>
          </div>
        </Group>
      </aside>
    </div>
  );
}
