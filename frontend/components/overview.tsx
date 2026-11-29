"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { ArrowRight, Cog, Fan, Gauge, Waves, Wind } from "lucide-react";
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
import { api, fmt, human, type Asset, type Run, type Series } from "@/lib/api";
import { Empty, Pill, Select, Start } from "./common";
const channels = ["vibration", "temperature", "pressure", "power", "speed"];
const icons = [Cog, Waves, Wind, Gauge, Fan];
const timeLabel = (n: number) =>
  String(Math.floor(n / 60)).padStart(2, "0") +
  ":" +
  String(n % 60).padStart(2, "0");
export default function Overview() {
  const [assets, setAssets] = useState<Asset[]>([]),
    [id, setId] = useState(""),
    [runs, setRuns] = useState<Run[]>([]),
    [series, setSeries] = useState<Series | null>(null),
    [channel, setChannel] = useState("vibration"),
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
  const pending = runs.filter(
    (x) => x.status === "waiting_for_approval",
  ).length;
  const cards = [
    ["Monitored assets", assets.length],
    ["Assets in alarm", assets.filter((x) => x.abnormal.length).length],
    ["Investigations", runs.length],
    ["Awaiting approval", pending],
  ] as const;
  return (
    <>
      <div className="pageHead">
        <div>
          <h1>Fleet overview</h1>
          <p>Inspect the latest operating window for each simulated asset.</p>
        </div>
        <Start initial={asset?.scenario_id} />
      </div>
      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}
      <dl className="stats">
        {cards.map(([name, value]) => (
          <div key={name}>
            <dt>{name}</dt>
            <dd>{assets.length ? value : "—"}</dd>
          </div>
        ))}
      </dl>
      <div className="midGrid">
        <section className="panel telemetry">
          <div className="panelHead">
            <div>
              <h2>Sensor telemetry</h2>
              <p className="assetCaption">
                {asset?.name} · {asset?.area}
              </p>
            </div>
            {asset && (
              <Select
                label="Telemetry equipment"
                value={id}
                onChange={(e) => setId(e.target.value)}
              >
                {assets.map((a) => (
                  <option key={a.id}>{a.id}</option>
                ))}
              </Select>
            )}
          </div>
          <div className="chartTabs" role="group" aria-label="Sensor channel">
            {channels.map((k) => (
              <button
                key={k}
                aria-pressed={k === channel}
                className={k === channel ? "selected" : ""}
                onClick={() => setChannel(k)}
              >
                {k}
              </button>
            ))}
          </div>
          <div className="reading">
            <strong>{latest === undefined ? "—" : fmt(latest)}</strong>
            <span>{unit}</span>
            <small>Last reading</small>
            {limit !== undefined && (
              <span className="operatingLimit">
                Limit{" "}
                <b>
                  {limit} {unit}
                </b>
              </span>
            )}
          </div>
          <div className="chart">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart
                data={points}
                margin={{ left: -12, right: 14, top: 8, bottom: 0 }}
              >
                <defs>
                  <linearGradient id="signal" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#eb7632" stopOpacity={0.28} />
                    <stop
                      offset="100%"
                      stopColor="#eb7632"
                      stopOpacity={0.025}
                    />
                  </linearGradient>
                </defs>
                <CartesianGrid
                  vertical={false}
                  stroke="var(--line)"
                  strokeDasharray="3 5"
                />
                <XAxis
                  dataKey="minute"
                  tickFormatter={timeLabel}
                  ticks={[0, 90, 180, 270, 360, 450]}
                  tickLine={false}
                  axisLine={false}
                  tick={{ fill: "var(--muted)", fontSize: 12 }}
                />
                <YAxis
                  domain={[
                    (min: number) => Math.floor(min * 0.85),
                    (max: number) =>
                      Math.ceil(Math.max(max, limit || 0) * 1.06),
                  ]}
                  tickLine={false}
                  axisLine={false}
                  tick={{ fill: "var(--muted)", fontSize: 12 }}
                />
                <Tooltip
                  labelFormatter={(n) => timeLabel(Number(n))}
                  contentStyle={{
                    background: "var(--panel)",
                    border: "1px solid var(--line)",
                    borderRadius: 6,
                  }}
                />
                {limit && (
                  <ReferenceLine
                    y={limit}
                    stroke="#939ba5"
                    strokeDasharray="5 4"
                  />
                )}
                <Area
                  isAnimationActive={false}
                  type="linear"
                  dataKey={channel}
                  stroke="#e97732"
                  fill="url(#signal)"
                  strokeWidth={2.6}
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
          <div className="chartFoot">
            <span>
              <i className="lineKey" />
              Measured signal
            </span>
            <span>
              <i className="limitKey" />
              Operating limit
            </span>
            <b>Elapsed time · hh:mm</b>
          </div>
          <details className="sampleTable">
            <summary>Inspect measurements</summary>
            <div className="tableWrap">
              <table>
                <thead>
                  <tr>
                    <th>Elapsed time</th>
                    <th>
                      {channel} ({unit})
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {points.map((row) => (
                    <tr key={row.minute}>
                      <td>{timeLabel(row.minute || 0)}</td>
                      <td>{row[channel] ?? "Missing"}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </details>
        </section>
        <section className="panel register">
          <div className="panelHead">
            <div>
              <h2>Equipment condition</h2>
            </div>
          </div>
          <div className="assetList">
            {assets.map((a, i) => {
              const Icon = icons[i % 5];
              return (
                <button
                  key={a.id}
                  aria-pressed={id === a.id}
                  className={id === a.id ? "asset current" : "asset"}
                  onClick={() => {
                    setId(a.id);
                    if (a.abnormal[0]) setChannel(a.abnormal[0]);
                  }}
                >
                  <span className="assetIcon">
                    <Icon size={20} />
                  </span>
                  <span className="assetText">
                    <b>{a.name}</b>
                    <small>{a.id}</small>
                  </span>
                  <Pill value={a.severity} />
                </button>
              );
            })}
          </div>
        </section>
      </div>
      <section className="panel history">
        <div className="panelHead">
          <div>
            <h2>Recent investigations</h2>
          </div>
          <Link className="textLink" href="/investigations">
            View all <ArrowRight size={14} />
          </Link>
        </div>
        {runs.length ? (
          <div className="tableWrap">
            <table>
              <thead>
                <tr>
                  <th>Incident</th>
                  <th>Equipment</th>
                  <th>Execution mode</th>
                  <th>Status</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {runs.slice(0, 5).map((r) => (
                  <tr key={r.id}>
                    <td className="mono">{r.incident.scenario_id}</td>
                    <td>{r.incident.equipment_id}</td>
                    <td>{human(r.mode)}</td>
                    <td>
                      <Pill value={r.status} />
                    </td>
                    <td>
                      <Link
                        href={"/investigations?id=" + r.id}
                        aria-label="Open investigation"
                      >
                        <ArrowRight size={15} />
                      </Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <Empty
            title="No investigations yet"
            detail="Start an investigation to review agent activity and findings here."
          />
        )}
      </section>
    </>
  );
}
