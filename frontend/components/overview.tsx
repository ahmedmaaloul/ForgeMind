"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { ChevronRight } from "lucide-react";
import {
  Area,
  AreaChart,
  CartesianGrid,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { api, fmtUnit, human, type Asset, type Run, type Series } from "@/lib/api";
import { runTime } from "./run-view";
import { CHANNELS, timeLabel, type Channel } from "@/lib/twin";
import { cn } from "@/lib/utils";
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from "@/components/ui/collapsible";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  ChoiceSelect,
  Dot,
  Empty,
  Group,
  PageHeader,
  Pill,
  Segmented,
  Start,
  StatusBadge,
  assetTone,
  textTone,
} from "./common";

const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
function summary(a: Asset) {
  if (a.abnormal.length) return a.abnormal.map(cap).join(", ") + " over limit";
  if (a.incomplete) return "Signal gap";
  return "Normal";
}

export default function Overview() {
  const [assets, setAssets] = useState<Asset[]>([]),
    [id, setId] = useState(""),
    [runs, setRuns] = useState<Run[]>([]),
    [series, setSeries] = useState<Series | null>(null),
    [channel, setChannel] = useState<Channel>("vibration"),
    [error, setError] = useState("");
  useEffect(() => {
    Promise.all([api<Asset[]>("/equipment"), api<Run[]>("/investigations")])
      .then(([a, r]) => {
        setAssets(a);
        setRuns(r);
        const first = a.find((x) => x.abnormal.includes("vibration")) || a[0];
        setId(first.id);
      })
      .catch((e) => setError(e.message));
  }, []);
  useEffect(() => {
    if (!id) return;
    let active = true;
    api<Series>("/equipment/" + id + "/sensors")
      .then((s) => {
        if (active) setSeries(s);
      })
      .catch((e) => setError(e.message));
    return () => {
      active = false;
    };
  }, [id]);
  const asset = assets.find((a) => a.id === id),
    unit = series?.units[channel] || "",
    points = series?.equipment_id === id ? series.samples : [],
    values = points.flatMap((p) =>
      p[channel] === null ? [] : [p[channel] as number],
    );
  const latest = values.at(-1),
    limit = asset?.thresholds[channel];
  const over = latest !== undefined && limit !== undefined && latest > limit;
  const pending = runs.filter((x) => x.status === "waiting_for_approval").length,
    attention = assets.filter((x) => x.severity !== "nominal").length;
  return (
    <>
      <PageHeader
        title="Fleet"
        detail={
          assets.length
            ? `${attention} of ${assets.length} assets need attention · ${runs.length} investigation${runs.length === 1 ? "" : "s"}${pending ? ` · ${pending} awaiting approval` : ""}`
            : "Loading the fleet…"
        }
      >
        <Start initial={asset?.scenario_id} />
      </PageHeader>
      {error && (
        <p className="mb-6 text-destructive" role="alert">
          {error}
        </p>
      )}
      <div className="grid items-start gap-8 xl:grid-cols-[minmax(0,1.7fr)_minmax(300px,1fr)]">
        <section
          aria-labelledby="hero-asset"
          className="min-w-0 overflow-hidden rounded-2xl bg-card shadow-soft"
        >
          <div className="flex flex-wrap items-start justify-between gap-4 px-6 pt-6 sm:px-8 sm:pt-7">
            <div className="min-w-0">
              <h2 id="hero-asset" className="text-[22px] font-semibold tracking-[-0.015em]">
                {asset?.name ?? "Loading…"}
              </h2>
              <p className="text-[14px] text-muted-foreground">
                {asset ? `${asset.id} · ${asset.area}` : "\u00a0"}
              </p>
            </div>
            <ChoiceSelect
              className="w-28"
              label="Telemetry equipment"
              value={id}
              onChange={setId}
              options={assets.map((a) => ({ value: a.id, label: a.id }))}
            />
          </div>
          <div className="flex flex-wrap items-end gap-x-5 gap-y-3 px-6 pt-5 sm:px-8">
            <p className="flex items-baseline gap-1.5">
              <strong className="text-[56px] leading-none font-semibold tracking-[-0.035em] tabular">
                {latest === undefined ? "—" : fmtUnit(latest, unit)}
              </strong>
              <span className="text-[20px] font-medium text-muted-foreground">{unit}</span>
            </p>
            {latest !== undefined && (
              <div className="grid gap-1.5 pb-1.5">
                <Pill tone={over ? "bad" : "ok"}>
                  {over ? "Above" : "Within"} limit of {fmtUnit(limit ?? 0, unit)} {unit}
                </Pill>
                <span className="text-[13px] text-muted-foreground">
                  Latest reading, {timeLabel(points.at(-1)?.minute ?? 0)} into the window
                </span>
              </div>
            )}
          </div>
          {/* One row always: on phones the control scrolls sideways instead of wrapping. */}
          <div className="overflow-x-auto px-6 pt-6 [scrollbar-width:none] sm:px-8">
            <Segmented
              label="Sensor channel"
              value={channel}
              onChange={(v) => setChannel(v as Channel)}
              options={CHANNELS.map((c) => ({ value: c, label: cap(c) }))}
            />
          </div>
          <div className="mt-4 h-[260px] pr-4 pl-1 sm:pr-6">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={points} margin={{ left: 24, right: 0, top: 16, bottom: 0 }}>
                <CartesianGrid vertical={false} stroke="var(--border)" />
                <XAxis
                  dataKey="minute"
                  tickFormatter={timeLabel}
                  ticks={[0, 120, 240, 360, 470]}
                  interval={0}
                  padding={{ left: 12, right: 4 }}
                  tickLine={false}
                  axisLine={false}
                  tick={{ fill: "var(--muted-foreground)", fontSize: 12 }}
                />
                <YAxis
                  width={44}
                  domain={[
                    (min: number) => Math.floor(min * 0.85),
                    (max: number) => Math.ceil(Math.max(max, limit || 0) * 1.08),
                  ]}
                  tickLine={false}
                  axisLine={false}
                  orientation="right"
                  tick={{ fill: "var(--muted-foreground)", fontSize: 12 }}
                />
                <Tooltip
                  cursor={{ stroke: "var(--input)" }}
                  labelFormatter={(n) => timeLabel(Number(n))}
                  formatter={(v) => [`${fmtUnit(Number(v), unit)} ${unit}`, cap(channel)]}
                  contentStyle={{
                    background: "var(--popover)",
                    border: "none",
                    borderRadius: 10,
                    boxShadow: "0 4px 20px rgb(0 0 0 / 0.12)",
                    color: "var(--popover-foreground)",
                    fontSize: 13,
                  }}
                />
                {limit && (
                  <ReferenceLine
                    y={limit}
                    stroke="var(--limit)"
                    strokeDasharray="4 4"
                    strokeOpacity={0.7}
                    label={{
                      value: `Limit ${limit}`,
                      position: "insideTopLeft",
                      fill: "var(--muted-foreground)",
                      fontSize: 12,
                    }}
                  />
                )}
                <Area
                  isAnimationActive={false}
                  type="linear"
                  dataKey={channel}
                  stroke="var(--signal)"
                  fill="var(--signal)"
                  fillOpacity={0.1}
                  strokeWidth={2}
                  activeDot={{ r: 4, strokeWidth: 0, fill: "var(--signal)" }}
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
          <div className="flex flex-wrap items-center justify-between gap-3 px-6 pt-3 pb-5 sm:px-8">
            <span className="text-[13px] text-muted-foreground">
              8 hours · one reading every 10 minutes
            </span>
            {asset && (
              <Link
                href={`/twin?asset=${asset.id}`}
                className="inline-flex items-center text-[14px] text-primary hover:underline"
              >
                View in Digital Twin
                <ChevronRight className="size-4" />
              </Link>
            )}
          </div>
          <Collapsible className="border-t">
            <CollapsibleTrigger className="group flex w-full items-center gap-1.5 px-6 py-3.5 text-[14px] text-primary sm:px-8">
              <ChevronRight className="size-4 transition-transform group-data-[state=open]:rotate-90" />
              Inspect measurements
            </CollapsibleTrigger>
            <CollapsibleContent>
              <div className="max-h-72 overflow-auto border-t">
                <Table>
                  <TableHeader className="sticky top-0 bg-card">
                    <TableRow>
                      <TableHead className="pl-8">Elapsed time</TableHead>
                      <TableHead>
                        {cap(channel)} ({unit})
                      </TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {points.map((row) => (
                      <TableRow key={row.minute}>
                        <TableCell className="pl-8 tabular text-muted-foreground">
                          {timeLabel(row.minute || 0)}
                        </TableCell>
                        <TableCell
                          className={cn(
                            "tabular",
                            limit !== undefined &&
                              (row[channel] ?? 0) > limit &&
                              "text-danger-text",
                          )}
                        >
                          {row[channel] ?? "Missing"}
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>
            </CollapsibleContent>
          </Collapsible>
        </section>
        <div className="grid min-w-0 gap-8">
          <Group title="Needs attention">
            <ul>
              {assets
                .filter((a) => assetTone(a) !== "ok")
                .map((a) => {
                  const current = a.id === id;
                  const tone = assetTone(a);
                  return (
                    <li
                      key={a.id}
                      className="relative flex items-center after:absolute after:right-0 after:bottom-0 after:left-4 after:h-px after:bg-border last:after:hidden"
                    >
                      <button
                        type="button"
                        aria-pressed={current}
                        onClick={() => {
                          setId(a.id);
                          if (a.abnormal[0]) setChannel(a.abnormal[0] as Channel);
                        }}
                        className={cn(
                          "flex min-w-0 flex-1 items-center gap-3 py-3 pl-4 text-left transition-colors hover:bg-black/[0.03] dark:hover:bg-white/[0.04]",
                          current && "bg-accent",
                        )}
                      >
                        <Dot tone={tone} />
                        <span className="grid min-w-0 flex-1">
                          <span className="truncate text-[15px] font-medium">{a.name}</span>
                          <span className={cn("truncate text-[13px]", textTone[tone])}>
                            {summary(a)}
                          </span>
                        </span>
                      </button>
                      <Link
                        href={`/twin?asset=${a.id}`}
                        className={cn(
                          "flex items-center self-stretch px-3 text-[14px] text-primary hover:underline",
                          current && "bg-accent",
                        )}
                      >
                        Replay
                        <ChevronRight className="size-4" />
                      </Link>
                    </li>
                  );
                })}
            </ul>
            {assets.some((a) => assetTone(a) === "ok") && (
              <p className="border-t px-4 py-3 text-[13px] text-muted-foreground">
                Normal:{" "}
                {assets
                  .filter((a) => assetTone(a) === "ok")
                  .map((a) => a.name)
                  .join(", ")}
              </p>
            )}
          </Group>
          <Group
            title="Recent investigations"
            action={
              <Link href="/investigations" className="text-[14px] text-primary hover:underline">
                See all
              </Link>
            }
          >
            {runs.length ? (
              <ul>
                {runs.slice(0, 5).map((r) => (
                  <li key={r.id} className="border-b last:border-b-0">
                    <Link
                      href={"/investigations?id=" + r.id}
                      className="flex items-center gap-3 px-4 py-3 hover:bg-black/[0.03] dark:hover:bg-white/[0.04]"
                    >
                      <span className="grid min-w-0 flex-1">
                        <span className="text-[15px] font-medium tabular">
                          {r.incident.scenario_id} · {r.incident.equipment_id}
                        </span>
                        <span className="truncate text-[13px] text-muted-foreground">
                          {cap(human(r.mode))} · {runTime(r)}
                        </span>
                      </span>
                      <StatusBadge value={r.status} />
                      <ChevronRight className="size-4 text-muted-foreground/60" />
                    </Link>
                  </li>
                ))}
              </ul>
            ) : (
              <Empty
                title="No investigations yet"
                detail="Start one on an asset that needs attention. Agent findings and the approval appear here."
              />
            )}
          </Group>
        </div>
      </div>
    </>
  );
}
