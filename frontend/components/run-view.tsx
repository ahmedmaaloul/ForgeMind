"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { useSearchParams, useRouter } from "next/navigation";
import { Background, ReactFlow, Position, type Node } from "@xyflow/react";
import { ArrowRight, Box, Check, ChevronRight, CircleCheck, CircleX } from "lucide-react";
import {
  api,
  fmt,
  human,
  type Run,
  type EventRow,
  type Claim,
  type Report,
} from "@/lib/api";
import { cn } from "@/lib/utils";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from "@/components/ui/collapsible";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { ScrollArea } from "@/components/ui/scroll-area";
import {
  ChoiceSelect,
  Dot,
  Empty,
  Group,
  PageHeader,
  Start,
  StatusBadge,
  type Tone,
} from "./common";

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
    const tone: Tone =
      status === "completed" ? "ok" : status === "pending" ? "neutral" : "warn";
    return {
      id,
      position: { x, y },
      sourcePosition: Position.Bottom,
      targetPosition: Position.Top,
      data: {
        label: (
          <div className="grid gap-0.5 text-left">
            <strong className="text-[14px] font-semibold capitalize">{id}</strong>
            <small className="flex items-center gap-1.5 text-[12px] text-muted-foreground">
              <Dot tone={tone} />
              {status}
            </small>
          </div>
        ),
      },
      // Known size up front, so fit-to-view frames the graph before nodes are measured.
      width: 168,
      height: 62,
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
    <div className="h-[400px] border-b bg-background/60">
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
        fitViewOptions={{ padding: "36px" }}
        nodesConnectable={false}
        panOnScroll={false}
        zoomOnScroll={false}
        proOptions={{ hideAttribution: true }}
      >
        <Background gap={16} color="var(--border)" />
      </ReactFlow>
    </div>
  );
}

const row =
  "relative px-5 py-3.5 after:absolute after:right-0 after:bottom-0 after:left-5 after:h-px after:bg-border last:after:hidden";
const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? "" : "s"}`;

function Claims({
  items,
  onCite,
}: {
  items: Claim[];
  onCite?: (id: string) => void;
}) {
  return items.length ? (
    <ul>
      {items.map((c, i) => (
        <li key={i} className={cn(row, "grid gap-2")}>
          <p className="text-[15px] leading-relaxed">{c.text}</p>
          {(c.confidence || c.evidence_ids.length > 0) && (
            <div className="flex flex-wrap items-center gap-1.5">
              {c.confidence && (
                <span className="mr-1 text-[13px] text-muted-foreground">
                  {cap(c.confidence)} confidence
                </span>
              )}
              {c.evidence_ids.map((id) => (
                <Badge key={id} variant="outline" asChild>
                  <a
                    href={"#ev-" + id}
                    onClick={() => onCite?.(id)}
                    className="rounded-full border-0 bg-secondary px-2.5 font-normal text-muted-foreground hover:text-primary"
                  >
                    {id.split("/").at(-1)?.replaceAll("_", " ")}
                  </a>
                </Badge>
              ))}
            </div>
          )}
        </li>
      ))}
    </ul>
  ) : (
    <p className="px-5 py-3.5 text-[15px] text-muted-foreground">None recorded.</p>
  );
}

function Fold({
  title,
  open,
  onOpenChange,
  children,
  id,
  meta,
}: {
  title: React.ReactNode;
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
  children: React.ReactNode;
  id?: string;
  meta?: React.ReactNode;
}) {
  return (
    <Collapsible
      id={id}
      open={open}
      onOpenChange={onOpenChange}
      className="relative scroll-mt-24 after:absolute after:right-0 after:bottom-0 after:left-5 after:h-px after:bg-border last:after:hidden"
    >
      <CollapsibleTrigger className="group flex w-full items-center gap-2 px-5 py-3.5 text-left text-[15px] hover:bg-black/[0.03] dark:hover:bg-white/[0.04]">
        <ChevronRight className="size-4 shrink-0 text-muted-foreground transition-transform group-data-[state=open]:rotate-90" />
        <span className="min-w-0 flex-1">{title}</span>
        {meta}
      </CollapsibleTrigger>
      <CollapsibleContent className="pb-3">{children}</CollapsibleContent>
    </Collapsible>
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
    [error, setError] = useState(""),
    [openEvidence, setOpenEvidence] = useState<Set<string>>(new Set());
  const toggleEvidence = (id: string, open: boolean) =>
    setOpenEvidence((old) => {
      const next = new Set(old);
      if (open) next.add(id);
      else next.delete(id);
      return next;
    });
  const cite = (id: string) => toggleEvidence(id, true);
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
  const missing = [
    ...new Set([...r.missing_information, ...r.critic_verdict.missing_evidence]),
  ];
  return (
    <div className="grid max-w-3xl gap-8">
      <Group>
        <div className="grid gap-3 px-5 py-4">
          <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
            <h2 className="text-[20px] font-semibold tracking-[-0.015em]">
              {run.incident.equipment_id}
            </h2>
            <span className="text-[13px] text-muted-foreground">
              Assessed severity: {human(r.severity)}
            </span>
            <Link
              href={run.incident.scenario_id.startsWith("RIG-")
                ? "/hydraulics?cycle=" + Number(run.incident.scenario_id.slice(4, 7)) +
                  (run.incident.scenario_id.endsWith("A") ? "&adaptive=true" : "")
                : run.incident.scenario_id.startsWith("SC-")
                  ? `/twin?asset=${run.incident.equipment_id}&scenario=${run.incident.scenario_id}`
                  : `/twin?asset=${run.incident.equipment_id}&run=${run.id}`}
              className="ml-auto inline-flex items-center gap-1 text-[14px] text-primary hover:underline"
            >
              <Box className="size-4" />
              {run.incident.scenario_id.startsWith("RIG-") ? "View cycle" : "View in 3D"}
            </Link>
          </div>
          <p className="text-[15px] leading-relaxed">{r.incident_summary}</p>
        </div>
      </Group>
      {(
        [
          ["Ranked hypotheses", r.ranked_hypotheses],
          ["Observed anomalies", r.observed_anomalies],
          ["Confidence assessment", [r.confidence_assessment]],
          ["Contradictory evidence", r.contradictory_evidence],
        ] as [string, Claim[]][]
      ).map(([title, claims]) => (
        <Group key={title} title={title}>
          <Claims items={claims} onCite={cite} />
        </Group>
      ))}
      <Group
        title="Critic review"
        action={<StatusBadge value={r.critic_verdict.verdict} />}
      >
        <div className={cn(row, "grid gap-1")}>
          <p className="text-[13px] text-muted-foreground">Missing information</p>
          <p className="text-[15px]">{missing.join(" ") || "None recorded."}</p>
        </div>
        {r.critic_verdict.revision_instructions.map((v, i) => (
          <p key={i} className={cn(row, "text-[15px]")}>
            {v}
          </p>
        ))}
        {(
          [
            "supported_claims",
            "unsupported_claims",
            "contradictions",
            "alternative_hypotheses",
          ] as const
        ).map((key) => (
          <Fold
            key={key}
            title={cap(human(key))}
            meta={
              <span className="text-[14px] text-muted-foreground tabular">
                {r.critic_verdict[key].length}
              </span>
            }
          >
            <Claims items={r.critic_verdict[key]} onCite={cite} />
          </Fold>
        ))}
      </Group>
      <Group
        title="Maintenance review"
        action={<StatusBadge value={r.approval_status} />}
      >
        <Claims items={r.recommended_actions} onCite={cite} />
        <div className="grid gap-4 px-5 pt-1 pb-5 empty:hidden">
          {run.status === "waiting_for_approval" && run.decision && (
            <Button
              className="w-fit rounded-full px-5"
              disabled={busy}
              onClick={() =>
                run.decision && decide(run.decision.decision, run.decision.reason)
              }
            >
              Retry recorded decision
            </Button>
          )}
          {run.status === "waiting_for_approval" && !run.decision && (
            <div className="grid gap-3 rounded-xl bg-muted p-4">
              <p className="flex items-center gap-2 text-[15px] font-medium">
                <Dot tone="warn" />
                Inspection awaiting your decision
              </p>
              <div className="grid gap-1.5">
                <Label htmlFor="review-note" className="text-[13px] font-normal text-muted-foreground">
                  Review note (required to reject)
                </Label>
                <Input
                  id="review-note"
                  value={reason}
                  onChange={(e) => setReason(e.target.value)}
                  maxLength={500}
                  className="rounded-lg border-0 bg-card shadow-[0_0_0_1px_var(--border)]"
                />
              </div>
              <div className="flex flex-wrap gap-2">
                <Button className="rounded-full px-5" disabled={busy} onClick={() => decide("approved")}>
                  <Check />
                  Approve ticket
                </Button>
                <Button
                  variant="outline"
                  className="rounded-full px-5"
                  disabled={busy || !reason.trim()}
                  onClick={() => decide("rejected")}
                >
                  Reject
                </Button>
              </div>
            </div>
          )}
          {run.decision && (
            <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
              {run.decision.decision === "approved" ? (
                <CircleCheck className="size-5 text-success" />
              ) : (
                <CircleX className="size-5 text-danger" />
              )}
              <span className="text-[15px] font-medium">
                {run.decision.decision === "approved" ? "Approved" : "Rejected"}
              </span>
              {run.ticket_id && (
                <p className="font-mono text-[13px] text-muted-foreground">{run.ticket_id}</p>
              )}
              {run.decision.reason && (
                <p className="basis-full text-[14px] text-muted-foreground">{run.decision.reason}</p>
              )}
            </div>
          )}
          {error && (
            <Alert variant="destructive">
              <AlertDescription role="alert">{error}</AlertDescription>
            </Alert>
          )}
        </div>
      </Group>
      <Group title="Evidence register">
        {r.supporting_evidence.map((e) => (
          <Fold
            key={e.id}
            id={"ev-" + e.id}
            open={openEvidence.has(e.id)}
            onOpenChange={(o) => toggleEvidence(e.id, o)}
            title={
              <span className="grid gap-0.5">
                {e.summary}
                {/* Evidence IDs are cited by readers, so they wrap rather than truncate. */}
                <span className="font-mono text-[12px] break-all text-muted-foreground">
                  {e.id}
                </span>
              </span>
            }
          >
            <pre className="mx-5 overflow-auto rounded-lg bg-muted p-3 font-mono text-xs">
              {JSON.stringify(e.values, null, 2)}
            </pre>
          </Fold>
        ))}
      </Group>
    </div>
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
      <PageHeader
        title={reports ? "Diagnostic reports" : "Live investigation"}
        detail={
          reports
            ? "Inspect the evidence and review proposed maintenance actions."
            : "Follow agent execution, tool calls and evidence collection."
        }
      >
        <Start />
      </PageHeader>
      {error && (
        <Alert variant="destructive" className="mb-5">
          <AlertDescription role="alert">{error}</AlertDescription>
        </Alert>
      )}
      {run ? (
        <>
          <div className="mb-8 flex flex-wrap items-center gap-x-4 gap-y-2">
            <ChoiceSelect
              className="w-full sm:w-80"
              label="Investigation"
              value={run.id}
              onChange={(v) =>
                router.push((reports ? "/reports" : "/investigations") + "?id=" + v)
              }
              options={runs.map((x) => ({
                value: x.id,
                label: `${x.incident.scenario_id} · ${x.incident.equipment_id} · ${runTime(x)}`,
              }))}
            />
            <StatusBadge value={run.status} />
            <span className="text-[13px] text-muted-foreground">
              {run.mock ? "Offline engine" : run.model} · {cap(human(run.mode))}
            </span>
          </div>
          {reports && run.report ? (
            <ReportBody report={run.report} run={run} refresh={refresh} />
          ) : (
            <div className="grid max-w-4xl gap-8">
              <Group
                title="Execution topology"
                action={
                  run.report && (
                    <Link href={"/reports?id=" + run.id} className="inline-flex items-center gap-1 text-[14px] text-primary hover:underline">
                      View report <ArrowRight className="size-4" />
                    </Link>
                  )
                }
              >
                <Workflow run={run} events={events} />
                <p className="flex flex-wrap gap-x-5 gap-y-1 px-5 py-3 text-[13px] text-muted-foreground tabular">
                  <span>{fmt(run.metrics.latency_ms)} ms</span>
                  <span>{plural(run.metrics.tool_calls, "tool call")}</span>
                  <span>{plural(run.metrics.refinements, "refinement")}</span>
                </p>
              </Group>
              {run.error && (
                <Alert variant="destructive">
                  <AlertDescription role="alert">{run.error}</AlertDescription>
                </Alert>
              )}
              <Group title="Agent findings">
                {Object.entries(run.findings).map(([r, c]) => (
                  <div key={r} className={cn(row, "grid gap-1.5")}>
                    <h3 className="flex items-baseline justify-between gap-3 text-[15px] font-semibold">
                      {cap(r)}
                      <span className="text-[13px] font-normal text-muted-foreground tabular">
                        {fmt(run.metrics.agent_latency_ms[r] || 0)} ms
                      </span>
                    </h3>
                    <ul className="grid list-disc gap-1 pl-5 text-[15px] text-muted-foreground">
                      {c.map((f, i) => (
                        <li key={i}>{f.text}</li>
                      ))}
                    </ul>
                  </div>
                ))}
                {!Object.keys(run.findings).length && (
                  <p className="px-5 py-3.5 text-[15px] text-muted-foreground">
                    No specialist findings recorded yet.
                  </p>
                )}
              </Group>
              <Group title="Execution events">
                <ScrollArea className="h-[420px]">
                  <ol>
                    {events
                      .slice()
                      .reverse()
                      .map((e) => (
                        <li key={e.sequence} className={cn(row, "grid gap-0.5 py-3")}>
                          <span className="flex items-baseline justify-between gap-3">
                            <strong className="text-[15px] font-medium">{cap(human(e.kind))}</strong>
                            <small className="text-[12px] text-muted-foreground tabular">
                              {e.timestamp.slice(11, 19)} UTC
                            </small>
                          </span>
                          <span className="text-[14px] text-muted-foreground">
                            {e.actor}
                            {e.detail ? " · " + e.detail : ""}
                          </span>
                        </li>
                      ))}
                  </ol>
                </ScrollArea>
              </Group>
            </div>
          )}
        </>
      ) : (
        <Group>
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
        </Group>
      )}
    </>
  );
}

/** Start time in the operator's locale, so repeated runs of one scenario stay distinguishable. */
export function runTime(r: Run) {
  return new Date(r.started_at).toLocaleString(undefined, {
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}
