"use client";
import { useEffect, useId, useState } from "react";
import { Plus } from "lucide-react";
import { useRouter } from "next/navigation";
import { api, human, type Run, type Scenario } from "@/lib/api";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";

export type Tone = "ok" | "warn" | "bad" | "neutral";

const tones: Record<string, Tone> = {
  nominal: "ok",
  completed: "ok",
  accepted: "ok",
  approved: "ok",
  elevated: "warn",
  running: "warn",
  pending: "warn",
  waiting_for_approval: "warn",
  needs_revision: "warn",
  critical: "bad",
  failed: "bad",
  rejected: "bad",
};
export const toneOf = (value: string): Tone => tones[value] ?? "neutral";

/** Asset status everywhere: any channel over its limit is red; a signal gap alone is orange. */
export function assetTone(a: { abnormal: string[]; incomplete: boolean }): Tone {
  if (a.abnormal.length) return "bad";
  if (a.incomplete) return "warn";
  return "ok";
}

const dotTone: Record<Tone, string> = {
  ok: "bg-success",
  warn: "bg-warning",
  bad: "bg-danger",
  neutral: "bg-muted-foreground/45",
};
export const textTone: Record<Tone, string> = {
  ok: "text-success-text",
  warn: "text-warning-text",
  bad: "text-danger-text",
  neutral: "text-muted-foreground",
};
const softTone: Record<Tone, string> = {
  ok: "bg-success-soft text-success-text",
  warn: "bg-warning-soft text-warning-text",
  bad: "bg-danger-soft text-danger-text",
  neutral: "bg-secondary text-muted-foreground",
};

export function Dot({ tone, className }: { tone: Tone; className?: string }) {
  return (
    <i
      aria-hidden
      className={cn("inline-block size-2 shrink-0 rounded-full", dotTone[tone], className)}
    />
  );
}

/** A state as a dot and a word, the way system apps show status. */
export function StatusBadge({ value }: { value: string }) {
  const tone = toneOf(value);
  const label = human(value);
  return (
    <span className="inline-flex items-center gap-1.5 text-[13px] whitespace-nowrap">
      <Dot tone={tone} />
      <span className={tone === "bad" ? textTone.bad : "text-muted-foreground"}>
        {label.charAt(0).toUpperCase() + label.slice(1)}
      </span>
    </span>
  );
}

/** A soft capsule for the one fact that deserves emphasis. */
export function Pill({
  tone,
  children,
  className,
}: {
  tone: Tone;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <span
      className={cn(
        "inline-flex h-6 w-fit items-center gap-1.5 rounded-full px-2.5 text-[12.5px] font-medium whitespace-nowrap",
        softTone[tone],
        className,
      )}
    >
      {children}
    </span>
  );
}

/** A grouped container with its heading set above it, as in System Settings. */
export function Group({
  title,
  action,
  children,
  className,
  id,
}: {
  title?: string;
  action?: React.ReactNode;
  children: React.ReactNode;
  className?: string;
  id?: string;
}) {
  const heading = useId();
  return (
    <section aria-labelledby={title ? id ?? heading : undefined} className={cn("min-w-0", className)}>
      {title && (
        <div className="mb-3 flex flex-wrap items-baseline justify-between gap-2 px-1">
          <h2 id={id ?? heading} className="text-[17px] font-semibold tracking-[-0.01em]">
            {title}
          </h2>
          {action}
        </div>
      )}
      <div className="overflow-hidden rounded-2xl bg-card shadow-soft">{children}</div>
    </section>
  );
}

export function Segmented({
  label,
  value,
  onChange,
  options,
  className,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  options: { value: string; label: string }[];
  className?: string;
}) {
  return (
    <ToggleGroup
      type="single"
      aria-label={label}
      value={value}
      onValueChange={(v) => v && onChange(v)}
      className={cn("w-fit flex-nowrap rounded-[9px] bg-secondary p-[3px]", className)}
    >
      {options.map((o) => (
        <ToggleGroupItem
          key={o.value}
          value={o.value}
          className="h-8 shrink-0 rounded-[7px]! px-3 text-[13px] font-medium text-foreground/80 hover:bg-transparent hover:text-foreground data-[state=on]:bg-card data-[state=on]:text-foreground data-[state=on]:shadow-[0_1px_3px_rgb(0_0_0/0.12)]"
        >
          {o.label}
        </ToggleGroupItem>
      ))}
    </ToggleGroup>
  );
}

export function Empty({ title, detail }: { title: string; detail: string }) {
  return (
    <div className="grid justify-items-center gap-1 px-6 py-12 text-center">
      <strong className="font-semibold">{title}</strong>
      <p className="max-w-sm text-[14px] text-muted-foreground">{detail}</p>
    </div>
  );
}

export function PageHeader({
  title,
  detail,
  children,
}: {
  title: string;
  detail?: React.ReactNode;
  children?: React.ReactNode;
}) {
  return (
    <div className="mb-8 flex flex-wrap items-center justify-between gap-x-6 gap-y-4">
      <div className="min-w-0">
        <h1 className="text-[34px] leading-[1.1] font-bold tracking-[-0.025em]">
          {title}
        </h1>
        {detail && (
          <p className="mt-2 text-[15px] leading-relaxed text-muted-foreground">{detail}</p>
        )}
      </div>
      {children}
    </div>
  );
}

export interface Choice {
  value: string;
  label: string;
}
/** A labelled pop-up button. The label names the trigger for assistive tech. */
export function ChoiceSelect({
  label,
  value,
  onChange,
  options,
  showLabel = false,
  className,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  options: Choice[];
  showLabel?: boolean;
  className?: string;
}) {
  const id = useId();
  return (
    // grid-cols-1 is minmax(0, 1fr): an implicit auto track would grow to the longest option.
    <div className={cn("grid grid-cols-1 gap-1", className)}>
      <Label
        htmlFor={id}
        className={showLabel ? "px-1 text-[12px] font-normal text-muted-foreground" : "sr-only"}
      >
        {label}
      </Label>
      {/* Radix treats "" as "no selection", so the value stays controlled throughout. */}
      <Select value={value} onValueChange={onChange}>
        <SelectTrigger
          id={id}
          className="h-8 w-full min-w-0 rounded-lg border-0 bg-card text-[14px] shadow-[0_0_0_1px_var(--border),0_1px_2px_rgb(0_0_0/0.05)]"
        >
          <SelectValue placeholder="Select…" />
        </SelectTrigger>
        <SelectContent className="rounded-xl">
          {options.map((o) => (
            <SelectItem key={o.value} value={o.value} className="rounded-md">
              {o.label}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </div>
  );
}

const modes = ["parallel_workflow", "single_agent", "manager_tools"];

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
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button className="h-9 rounded-full px-4">
          <Plus />
          New investigation
        </Button>
      </DialogTrigger>
      <DialogContent className="rounded-2xl border-0 sm:max-w-md">
        <form onSubmit={start} className="grid gap-5">
          <DialogHeader>
            <DialogTitle className="text-[20px] font-semibold tracking-[-0.015em]">
              New investigation
            </DialogTitle>
            <DialogDescription>
              Choose a recorded operating window. Agents run offline unless a
              live model is configured.
            </DialogDescription>
          </DialogHeader>
          <ChoiceSelect
            showLabel
            label="Operating window"
            value={scenario}
            onChange={setScenario}
            options={cases.map((c) => ({
              value: c.id,
              label: `${c.id} · ${c.equipment_id} · ${c.title}`,
            }))}
          />
          <ChoiceSelect
            showLabel
            label="Execution mode"
            value={mode}
            onChange={setMode}
            options={modes.map((m) => {
              const h = human(m);
              return { value: m, label: h.charAt(0).toUpperCase() + h.slice(1) };
            })}
          />
          {error && (
            <p role="alert" className="text-sm text-destructive">
              {error}
            </p>
          )}
          <DialogFooter>
            <Button type="submit" className="rounded-full px-5" disabled={busy || !scenario}>
              {busy ? "Starting…" : "Start investigation"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
