"use client";
import { useEffect, useState } from "react";
import { ArrowRight, ChevronDown, Inbox, Plus, X } from "lucide-react";
import { useRouter } from "next/navigation";
import { api, human, type Run, type Scenario } from "@/lib/api";
import { Button } from "./ui/button";
export function Pill({ value }: { value: string }) {
  return (
    <span className={"pill " + value}>
      <i className="dot" />
      {human(value)}
    </span>
  );
}
export function Empty({ title, detail }: { title: string; detail: string }) {
  return (
    <div className="empty">
      <Inbox size={23} />
      <strong>{title}</strong>
      <p>{detail}</p>
    </div>
  );
}
export function Select({
  label,
  ...props
}: React.SelectHTMLAttributes<HTMLSelectElement> & { label: string }) {
  return (
    <span className="select">
      <select aria-label={label} {...props} />
      <ChevronDown size={14} />
    </span>
  );
}
export function Start({ initial }: { initial?: string }) {
  const [open, setOpen] = useState(false),
    [cases, setCases] = useState<Scenario[]>([]),
    [scenario, setScenario] = useState(""),
    [mode, setMode] = useState("parallel_workflow"),
    [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  const router = useRouter();
  useEffect(() => {
    if (open) {
      api<Scenario[]>("/scenarios")
        .then((v) => {
          setCases(v);
          setScenario(initial || v[0]?.id || "");
        })
        .catch((e) => setError(e.message));
    }
  }, [open, initial]);
  async function start(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError("");
    try {
      const run = await api<Run>("/investigations", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ scenario_id: scenario, mode }),
      });
      setOpen(false);
      router.push("/investigations?id=" + run.id);
      window.dispatchEvent(new Event("forge-runs"));
    } catch (e) {
      setError(String(e));
    } finally {
      setBusy(false);
    }
  }
  return (
    <>
      <Button onClick={() => setOpen(true)}>
        <Plus size={16} />
        New investigation
      </Button>
      {open && (
        <dialog
          aria-labelledby="new-investigation-title"
          ref={(node) => {
            if (node && !node.open) node.showModal();
          }}
          onCancel={() => setOpen(false)}
        >
          <form onSubmit={start}>
            <div className="modalhead">
              <h2 id="new-investigation-title">New investigation</h2>
              <button
                type="button"
                className="iconBtn"
                aria-label="Close"
                onClick={() => setOpen(false)}
              >
                <X size={17} />
              </button>
            </div>
            <label>
              Operating window
              <Select
                label="Operating window"
                value={scenario}
                onChange={(e) => setScenario(e.target.value)}
              >
                {cases.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.id} · {c.equipment_id} · {c.title}
                  </option>
                ))}
              </Select>
            </label>
            <label>
              Execution mode
              <Select
                label="Execution mode"
                value={mode}
                onChange={(e) => setMode(e.target.value)}
              >
                {["parallel_workflow", "single_agent", "manager_tools"].map(
                  (m) => (
                    <option key={m} value={m}>
                      {human(m)}
                    </option>
                  ),
                )}
              </Select>
            </label>
            {error && <p role="alert">{error}</p>}
            <Button disabled={busy || !scenario}>
              {busy ? "Starting…" : "Start investigation"}
              <ArrowRight size={16} />
            </Button>
          </form>
        </dialog>
      )}
    </>
  );
}
