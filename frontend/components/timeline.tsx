"use client";
import { cn } from "@/lib/utils";
import type { ReadingState } from "@/lib/twin";

const fill: Record<ReadingState, string> = {
  nominal: "bg-foreground/15",
  elevated: "bg-warning",
  over_limit: "bg-danger",
  no_signal: "bg-foreground/5",
};

/**
 * One hairline segment per 10-minute sample: quiet when normal, red where a
 * reading is over its limit. Discrete because the window has 48 readings.
 */
export function FaultTimeline({
  states,
  current,
  onSelect,
  label,
  className,
}: {
  states: ReadingState[];
  current?: number;
  onSelect?: (index: number) => void;
  label: string;
  className?: string;
}) {
  const over = states.filter((s) => s === "over_limit").length,
    missing = states.filter((s) => s === "no_signal").length;
  return (
    <div
      role="img"
      aria-label={`${label}: ${states.length} samples, ${over} over limit${missing ? `, ${missing} missing` : ""}.`}
      className={cn("relative flex h-1 gap-px", onSelect && "cursor-pointer py-1.5 -my-1.5 h-4", className)}
      onPointerDown={(e) => {
        if (!onSelect) return;
        const box = e.currentTarget.getBoundingClientRect();
        const i = Math.floor(((e.clientX - box.left) / box.width) * states.length);
        onSelect(Math.max(0, Math.min(states.length - 1, i)));
      }}
    >
      {states.map((s, i) => (
        <span
          key={i}
          className={cn(
            "flex-1 first:rounded-l-full last:rounded-r-full",
            fill[s],
            current !== undefined && i > current && "opacity-45",
          )}
        />
      ))}
    </div>
  );
}
