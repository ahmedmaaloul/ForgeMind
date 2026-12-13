import { ChevronDown } from "lucide-react";
import { Group, Pill, Segmented } from "@/components/common";
import { cn } from "@/lib/utils";
import { fmt, human } from "@/lib/api";
import {
  components,
  names,
  type Report,
  type Scenario,
  type Option,
} from "./model";

const euros = new Intl.NumberFormat("en", {
  style: "currency",
  currency: "EUR",
});
const money = (value: number) => euros.format(value);
function lowest(s: Scenario) {
  const cost = Math.min(...s.rows.map((r) => r.total));
  return s.rows.filter((r) => r.total === cost);
}
function event(row: Option) {
  if (row.hour === null) return "No stop";
  const label = row.event === "planned" ? "Service" : "Repair";
  return `${label} at hour ${fmt(row.hour)} · ${fmt(row.downtime)} h offline`;
}
function difference(value: number) {
  if (!value) return "Same cost";
  return money(Math.abs(value)) + (value > 0 ? " less" : " more");
}

function Quote({ scenario }: { scenario: Scenario }) {
  const available = scenario.rows.filter((r) => r.break_even_eur !== null);
  const option = available.sort((a, b) => a.total - b.total)[0];
  const limit = option?.break_even_eur;
  const alternative = scenario.rows
    .filter((r) => r.event !== "planned")
    .sort((a, b) => a.total - b.total)[0];
  return (
    <div className="border-t pt-4 text-sm leading-relaxed">
      <h3 className="font-semibold">Service quote</h3>
      {limit == null ? (
        "Both schedules reach the repair limit by the service hour."
      ) : limit < 0 ? (
        "Even with free parts and labor, planned downtime and operating costs exceed the cheapest alternative."
      ) : (
        <>
          {names[option.strategy]} matches the cost of{" "}
          <span className="font-medium">{names[alternative.strategy]}</span> at
          a parts and labor quote of{" "}
          <b className="font-semibold tabular text-primary">{money(limit)}</b>.
          {limit > 0 && " A lower quote makes service cheaper."}
        </>
      )}
    </div>
  );
}

function CostBars({ scenario, twin }: { scenario: Scenario; twin: boolean }) {
  const max = Math.max(1, ...scenario.rows.map((r) => r.total));
  const keys = (
    Object.keys(components) as Array<keyof typeof components>
  ).filter((k) => twin || k !== "electricity");
  return (
    <div className="grid gap-5">
      <div className="flex flex-wrap gap-x-4 gap-y-1 text-[13px] text-muted-foreground">
        {keys.map((k) => (
          <span key={k} className="flex items-center gap-1.5">
            <i className={cn("size-2.5 rounded-sm", components[k][1])} />
            {components[k][0]}
          </span>
        ))}
      </div>
      {scenario.rows.map((row) => (
        <details key={row.strategy} className="group min-w-0">
          <summary className="cursor-pointer list-none rounded-lg focus-visible:outline-primary">
            <div className="flex flex-wrap items-baseline justify-between gap-x-3 font-semibold">
              <span className="flex items-center gap-1">
                {names[row.strategy]}
                <ChevronDown className="size-4 text-muted-foreground group-open:rotate-180" />
              </span>
              <span className="tabular">{money(row.total)}</span>
            </div>
            <div
              className="my-2 flex h-3 overflow-hidden rounded bg-muted"
              aria-hidden
            >
              {keys.map((k) => (
                <span
                  key={k}
                  className={components[k][1]}
                  style={{ width: (100 * row.costs[k]) / max + "%" }}
                />
              ))}
            </div>
            <div className="flex flex-wrap justify-between gap-x-2 gap-y-1 text-[13px] text-muted-foreground">
              <span>{event(row)}</span>
              <span
                className={cn("tabular", row.savings > 0 && "text-primary")}
              >
                {row.strategy === "continue"
                  ? "Baseline"
                  : difference(row.savings)}
              </span>
            </div>
          </summary>
          <dl className="mt-3 grid grid-cols-2 gap-3 rounded-xl bg-muted p-4 text-[13px] sm:grid-cols-4">
            {keys.map((k) => (
              <div key={k}>
                <dt className="text-muted-foreground">{components[k][0]}</dt>
                <dd className="font-medium tabular">{money(row.costs[k])}</dd>
              </div>
            ))}
          </dl>
        </details>
      ))}
    </div>
  );
}

export default function Results({
  report,
  selected,
  select,
}: {
  report: Report;
  selected: string;
  select: (v: string) => void;
}) {
  const scenario = report.cases.find((s) => s.name === selected)!;
  const best = lowest(scenario);
  const { source, days, reduction, service_hour } = report.inputs;
  const twin = source.kind === "twin";
  const labels = twin ? ["Fast", "Base", "Slow"] : ["Early", "Central", "Late"];
  const options = report.cases.map((s, i) => ({
    label: labels[i],
    value: s.name,
  }));
  return (
    <div className="grid min-w-0 content-start gap-7">
      <Group>
        <div className="grid gap-6 p-5 sm:p-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="text-xl font-semibold tracking-tight">
              {twin ? "Fault growth" : "Remaining life"}
            </h2>
            <Segmented
              label="Sensitivity case"
              options={options}
              value={selected}
              onChange={select}
            />
          </div>
          <div aria-live="polite">
            <p className="text-sm text-muted-foreground">
              {twin
                ? `${source.equipment_id} · ${human(source.fault)} · ${fmt(100 - scenario.remaining)}% severity · ${fmt(scenario.rate_per_day)} points per day`
                : `Engine ${source.engine} · ${source.mode} · cycle ${source.cycle} · ${scenario.remaining} cycles left`}
            </p>
            <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1">
              <strong className="text-[27px] leading-tight font-semibold tracking-tight">
                {best.length === 1
                  ? names[best[0].strategy]
                  : `${best.length} options tied`}
              </strong>
              <Pill tone="neutral">Lowest cost</Pill>
            </div>
            <p className="mt-1 text-sm leading-relaxed">
              {money(best[0].total)} over {days} {days === 1 ? "day" : "days"}.{" "}
              {best[0].savings > 0
                ? `${money(best[0].savings)} less than continuing at full output.`
                : "Continuing at full output costs the same or less than the alternatives."}
            </p>
          </div>
          <CostBars scenario={scenario} twin={twin} />
          <p className="text-[13px] leading-relaxed text-muted-foreground">
            Select a row for the cost breakdown. Reduced output assumes{" "}
            {fmt(reduction)}% {twin ? "less load" : "fewer cycles"}. Planned
            service starts at hour {service_hour} if the repair limit has yet to
            be reached.
          </p>
          <Quote scenario={scenario} />
        </div>
      </Group>
      <Group title="What changes the decision?">
        <div className="divide-y">
          {report.cases.map((s, i) => {
            const winners = lowest(s);
            return (
              <button
                key={s.name}
                type="button"
                aria-pressed={selected === s.name}
                onClick={() => select(s.name)}
                className={cn(
                  "flex w-full flex-wrap items-center justify-between gap-2 px-5 py-4 text-left text-sm hover:bg-muted",
                  selected === s.name && "bg-accent",
                )}
              >
                <span>
                  {labels[i]} · {fmt(twin ? s.rate_per_day : s.remaining)}{" "}
                  {twin ? "points per day" : "cycles"}
                </span>
                <span className="text-right font-medium">
                  {winners.length === 4
                    ? "All options"
                    : winners.map((w) => names[w.strategy]).join(" or ")}{" "}
                  · {money(winners[0].total)}
                </span>
              </button>
            );
          })}
        </div>
        <p className="border-t px-5 py-4 text-[13px] text-muted-foreground">
          Each case shows the lowest cost under that assumption. The cases carry
          no probability weights.
        </p>
      </Group>
      <Group title="Operating impact">
        <div className="overflow-x-auto">
          <table className="w-full text-right text-[13px] whitespace-nowrap tabular">
            <thead className="text-muted-foreground">
              <tr>
                {[
                  "Strategy",
                  "Lost output¹",
                  ...(twin
                    ? ["Energy", "Peak temp", "End temp", "End severity"]
                    : ["Cycles delivered"]),
                ].map((label) => (
                  <th
                    key={label}
                    className="px-3 py-4 font-medium first:pl-5 first:text-left last:pr-5"
                  >
                    {label}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {scenario.rows.map((r) => (
                <tr key={r.strategy} className="border-t">
                  <th className="py-4 pl-5 text-left font-medium">
                    {names[r.strategy]}
                  </th>
                  {[
                    fmt(r.lost_hours) + " h",
                    ...(twin
                      ? [
                          fmt(r.kwh!) + " kWh",
                          fmt(r.peak_c!) + " °C",
                          fmt(r.end_c!) + " °C",
                          fmt(r.end_severity!) + "%",
                        ]
                      : [fmt(r.cycles!)]),
                  ].map((v, i) => (
                    <td key={i} className="px-3 last:pr-5">
                      {v}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="border-t px-5 py-4 text-[13px] leading-relaxed text-muted-foreground">
          ¹ Lost output combines downtime and forgone production in equivalent
          hours at full output.{" "}
          {twin
            ? `The simulation starts at ${scenario.start_c} °C from seed ${source.seed}.`
            : "Cycle totals include production after a repair or service."}
        </p>
      </Group>
    </div>
  );
}
