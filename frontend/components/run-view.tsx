"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { useSearchParams, useRouter } from "next/navigation";
import { Background, ReactFlow, Position, type Node } from "@xyflow/react";
import { ArrowRight, Check } from "lucide-react";
import {
  api,
  fmt,
  human,
  type Run,
  type EventRow,
  type Claim,
  type Report,
} from "@/lib/api";
import { Empty, Pill, Select, Start } from "./common";
import { Button } from "./ui/button";

function Workflow({ run, events }: { run: Run; events: EventRow[] }) {
  const baseline = run.mode === "single_agent";
  const positions: Record<string, [number, number]> = baseline
    ? { baseline: [240, 25], approval: [240, 155] }
    : {
        supervisor: [240, 0],
        sensor: [20, 100],
        knowledge: [240, 100],
        maintenance: [460, 100],
        critic: [240, 200],
        approval: [240, 300],
      };
  const nodes: Node[] = Object.entries(positions).map(([id, [x, y]]) => {
    const e = events
      .filter(
        (e) =>
          e.actor === id &&
          ["agent_started", "agent_completed", "agent_failed"].includes(e.kind),
      )
      .at(-1);
    const status =
      id === "approval" && run.status === "waiting_for_approval"
        ? "waiting for approval"
        : e
          ? {
              agent_started: "running",
              agent_completed: "completed",
              agent_failed: "failed",
            }[e.kind] || "pending"
          : "pending";
    return {
      id,
      position: { x, y },
      sourcePosition: Position.Bottom,
      targetPosition: Position.Top,
      data: {
        label: (
          <div className="flowLabel">
            <strong>{id}</strong>
            <small>
              <i
                className={
                  "dot " +
                  (status === "completed"
                    ? "green"
                    : status === "pending"
                      ? "neutral"
                      : "orange")
                }
              />
              {status}
            </small>
          </div>
        ),
      },
      draggable: false,
    };
  });
  const pairs = baseline
    ? [["baseline", "approval"]]
    : [
        ...["sensor", "knowledge", "maintenance"].flatMap((r) => [
          ["supervisor", r],
          [r, "critic"],
        ]),
        ["critic", "approval"],
      ];
  return (
    <div className="flow">
      <ReactFlow
        key={run.mode}
        nodes={nodes}
        edges={pairs.map(([source, target]) => ({
          id: source + target,
          source,
          target,
          type: "smoothstep",
        }))}
        fitView
        fitViewOptions={{ padding: 0.15 }}
        nodesConnectable={false}
        panOnScroll={false}
        zoomOnScroll={false}
        proOptions={{ hideAttribution: true }}
      >
        <Background gap={16} color="var(--line)" />
      </ReactFlow>
    </div>
  );
}

function Claims({ items }: { items: Claim[] }) {
  return items.length ? (
    <ul className="claims">
      {items.map((c, i) => (
        <li key={i}>
          {c.confidence && (
            <b className="confidence">{c.confidence} confidence</b>
          )}
          <div>{c.text}</div>
          <div className="refs">
            {c.evidence_ids.map((id) => (
              <a
                key={id}
                href={"#ev-" + id}
                onClick={() => {
                  const el = document.getElementById("ev-" + id);
                  if (el instanceof HTMLDetailsElement) el.open = true;
                }}
              >
                {id.split("/").at(-1)?.replaceAll("_", " ")}
              </a>
            ))}
          </div>
        </li>
      ))}
    </ul>
  ) : (
    <p className="muted">None recorded.</p>
  );
}

function ReportBody({
  report: r,
  run,
  refresh,
}: {
  report: Report;
  run: Run;
  refresh: () => void;
}) {
  const [reason, setReason] = useState(""),
    [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  async function decide(decision: string, note = reason) {
    setBusy(true);
    setError("");
    try {
      await api("/investigations/" + run.id + "/approval", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ decision, reason: note }),
      });
      refresh();
    } catch (e) {
      setError(String(e));
    } finally {
      setBusy(false);
    }
  }
  return (
    <>
      <div className="panel section">
        <div className="row">
          <h2>{run.incident.equipment_id}</h2>
          <Pill value={r.severity} />
        </div>
        <p>{r.incident_summary}</p>
      </div>
      <div className="detailGrid">
        {(
          [
            ["Ranked hypotheses", r.ranked_hypotheses],
            ["Observed anomalies", r.observed_anomalies],
            ["Confidence assessment", [r.confidence_assessment]],
            ["Contradictory evidence", r.contradictory_evidence],
          ] as [string, Claim[]][]
        ).map(([title, claims]) => (
          <section key={title} className="panel section">
            <h2>{title}</h2>
            <Claims items={claims} />
          </section>
        ))}
      </div>
      <section className="panel section">
        <div className="row">
          <h2>Critic review</h2>
          <Pill value={r.critic_verdict.verdict} />
        </div>
        <h3>Missing information</h3>
        <p>
          {[
            ...new Set([
              ...r.missing_information,
              ...r.critic_verdict.missing_evidence,
            ]),
          ].join(" ") || "None recorded."}
        </p>
        {r.critic_verdict.revision_instructions.map((v, i) => (
          <p key={i}>{v}</p>
        ))}
        {(
          [
            "supported_claims",
            "unsupported_claims",
            "contradictions",
            "alternative_hypotheses",
          ] as const
        ).map((key) => (
          <details key={key}>
            <summary>
              {human(key)} ({r.critic_verdict[key].length})
            </summary>
            <Claims items={r.critic_verdict[key]} />
          </details>
        ))}
      </section>
      <section className="panel section">
        <div className="row">
          <h2>Maintenance review</h2>
          <Pill value={r.approval_status} />
        </div>
        <Claims items={r.recommended_actions} />
        {run.status === "waiting_for_approval" && run.decision && (
          <Button
            disabled={busy}
            onClick={() =>
              run.decision && decide(run.decision.decision, run.decision.reason)
            }
          >
            Retry recorded decision
          </Button>
        )}
        {run.status === "waiting_for_approval" && !run.decision && (
          <div className="approval">
            <label>
              Review note <small>(required for rejection)</small>
              <input
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                maxLength={500}
              />
            </label>
            <div className="row">
              <Button disabled={busy} onClick={() => decide("approved")}>
                <Check size={15} />
                Approve ticket
              </Button>
              <Button
                variant="outline"
                disabled={busy || !reason.trim()}
                onClick={() => decide("rejected")}
              >
                Reject
              </Button>
            </div>
          </div>
        )}
        {run.decision && (
          <p>
            Decision recorded · {run.decision.decision} {run.decision.reason}
          </p>
        )}
        {run.ticket_id && <p className="mono">{run.ticket_id}</p>}
        {error && <p role="alert">{error}</p>}
      </section>
      <section className="panel section">
        <h2>Evidence register</h2>
        {r.supporting_evidence.map((e) => (
          <details key={e.id} id={"ev-" + e.id}>
            <summary>
              {e.summary} <small>{e.id}</small>
            </summary>
            <pre>{JSON.stringify(e.values, null, 2)}</pre>
          </details>
        ))}
      </section>
    </>
  );
}

export default function RunView({ reports = false }: { reports?: boolean }) {
  const params = useSearchParams(),
    router = useRouter(),
    requested = params.get("id");
  const [runs, setRuns] = useState<Run[]>([]),
    [run, setRun] = useState<Run | null>(null),
    [events, setEvents] = useState<EventRow[]>([]),
    [error, setError] = useState(""),
    [epoch, setEpoch] = useState(0),
    [loaded, setLoaded] = useState(false);
  const refresh = () => setEpoch((x) => x + 1);
  useEffect(() => {
    let active = true;
    setLoaded(false);
    setError("");
    api<Run[]>("/investigations")
      .then((list) => {
        if (!active) return;
        const filtered = reports ? list.filter((r) => r.report) : list;
        setRuns(filtered);
        setRun(filtered.find((x) => x.id === requested) || filtered[0] || null);
        setLoaded(true);
      })
      .catch((e) => {
        if (active) setError(e.message);
      });
    return () => {
      active = false;
    };
  }, [requested, reports, epoch]);
  const key = run?.id;
  useEffect(() => {
    setEvents([]);
    if (!key || reports) return;
    let active = true;
    const es = new EventSource(
      "/api/v1/investigations/" + key + "/events?follow_approval=true",
    );
    let pending: ReturnType<typeof setTimeout> | undefined;
    const update = () =>
      api<Run>("/investigations/" + key)
        .then((r) => {
          if (active) setRun(r);
        })
        .catch((e) => {
          if (active) setError(e.message);
        });
    es.onmessage = (e) => {
      const item: EventRow = JSON.parse(e.data);
      setEvents((old) =>
        old.some((x) => x.sequence === item.sequence) ? old : [...old, item],
      );
      if (!pending)
        pending = setTimeout(() => {
          pending = undefined;
          void update();
        }, 150);
    };
    es.addEventListener("settled", () => {
      es.close();
      void update();
    });
    return () => {
      active = false;
      clearTimeout(pending);
      es.close();
    };
  }, [key, reports]);
  return (
    <>
      <div className="pageHead">
        <div>
          <h1>{reports ? "Diagnostic reports" : "Live investigation"}</h1>
          <p>
            {reports
              ? "Inspect the evidence and review proposed maintenance actions."
              : "Follow agent execution, tool calls and evidence collection."}
          </p>
        </div>
        <Start />
      </div>
      {error && (
        <div className="error" role="alert">
          {error}
        </div>
      )}
      {run ? (
        <>
          <div className="runBar">
            <Select
              label="Investigation"
              value={run.id}
              onChange={(e) =>
                router.push(
                  (reports ? "/reports" : "/investigations") +
                    "?id=" +
                    e.target.value,
                )
              }
            >
              {runs.map((x) => (
                <option key={x.id} value={x.id}>
                  {x.incident.scenario_id} · {x.incident.equipment_id} ·{" "}
                  {x.id.slice(0, 8)}
                </option>
              ))}
            </Select>
            <Pill value={run.status} />
            <span className="mono">
              {run.mock ? "Mock engine" : run.model} · {human(run.mode)}
            </span>
          </div>
          {reports && run.report ? (
            <ReportBody report={run.report} run={run} refresh={refresh} />
          ) : (
            <>
              <section className="panel">
                <div className="panelHead">
                  <div>
                    <h2>Execution topology</h2>
                  </div>
                  {run.report && (
                    <Link className="textLink" href={"/reports?id=" + run.id}>
                      View report <ArrowRight size={15} />
                    </Link>
                  )}
                </div>
                <Workflow run={run} events={events} />
                <div className="flowFoot">
                  <span>{fmt(run.metrics.latency_ms)} ms execution</span>
                  <span>{run.metrics.tool_calls} tool calls</span>
                  <span>{run.metrics.refinements} refinements</span>
                </div>
              </section>
              {run.error && <p role="alert">{run.error}</p>}
              <div className="detailGrid">
                <section className="panel section">
                  <h2>Agent findings</h2>
                  {Object.entries(run.findings).map(([r, c]) => (
                    <div key={r}>
                      <h3>
                        {r} · {fmt(run.metrics.agent_latency_ms[r] || 0)} ms
                      </h3>
                      <ul>
                        {c.map((f, i) => (
                          <li key={i}>{f.text}</li>
                        ))}
                      </ul>
                    </div>
                  ))}
                  {!Object.keys(run.findings).length && (
                    <p className="muted">No specialist findings recorded.</p>
                  )}
                </section>
                <section className="panel section">
                  <h2>Execution events</h2>
                  <div className="eventList">
                    {events
                      .slice()
                      .reverse()
                      .map((e) => (
                        <div key={e.sequence}>
                          <small>{e.timestamp.slice(11, 23)} UTC</small>
                          <strong>{human(e.kind)}</strong>
                          <span>
                            {e.actor}
                            {e.detail ? " · " + e.detail : ""}
                          </span>
                        </div>
                      ))}
                  </div>
                </section>
              </div>
            </>
          )}
        </>
      ) : (
        <section className="panel">
          <Empty
            title={
              loaded
                ? reports
                  ? "No reports yet"
                  : "No investigations yet"
                : "Loading investigations…"
            }
            detail={
              reports
                ? "Start an investigation to generate a report for review."
                : "Choose a simulated incident to begin collecting evidence."
            }
          />
        </section>
      )}
    </>
  );
}
