"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowRight } from "lucide-react";
import { api, type Run } from "@/lib/api";
import { Button } from "./ui/button";

type Input =
  | { cycle: number; adaptive?: boolean }
  | { equipment_id: string; csv: string }
  | {
      equipment_id: string;
      fault: string;
      severity: number;
      onset_minute: number;
      seed: number;
    };

export function InvestigateWindow({
  input,
  disabled,
}: {
  input: Input;
  disabled?: boolean;
}) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  async function start() {
    setBusy(true);
    setError("");
    try {
      const health = await api<{ mock: boolean; model: string }>("/health");
      if (
        !health.mock &&
        !window.confirm(
          `Send sampled measurements and statistics to the configured model service (${health.model}) and save this investigation locally?`,
        )
      )
        return;
      const run = await api<Run>("/investigations/window", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          window: input,
          allow_live: health.mock ? undefined : true,
        }),
      });
      router.push("/investigations?id=" + run.id);
    } catch (e) {
      setError(String(e));
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="grid gap-2">
      <Button
        className="rounded-full"
        disabled={busy || disabled}
        onClick={start}
      >
        {busy ? "Starting…" : "Investigate readings"} <ArrowRight />
      </Button>
      <p className="text-[12px] leading-relaxed text-muted-foreground">
        Saves these readings and the report locally.
      </p>
      {error && (
        <p className="text-sm text-destructive" role="alert">
          {error}
        </p>
      )}
    </div>
  );
}
