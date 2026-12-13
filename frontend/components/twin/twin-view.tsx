"use client";
import Link from "next/link";
import dynamic from "next/dynamic";
import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import {
  Download,
  FileUp,
  Pause,
  Play,
  RotateCcw,
  Shuffle,
  Tag as TagIcon,
} from "lucide-react";
import {
  api,
  fmtUnit,
  type Asset,
  type ImportedWindow,
  type SandboxWindow,
  type Scenario,
  type Series,
} from "@/lib/api";
import {
  CHANNELS,
  COMPONENTS,
  baselineOf,
  faultsOf,
  familyOf,
  gapsOf,
  readingsAt,
  timeLabel,
  worstStates,
  type Channel,
  type Reading,
} from "@/lib/twin";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { Slider } from "@/components/ui/slider";
import {
  ChoiceSelect,
  Dot,
  Group,
  PageHeader,
  Pill,
  Segmented,
  textTone,
  type Tone,
} from "@/components/common";
import { InvestigateWindow } from "@/components/investigate-window";
import { FaultTimeline } from "@/components/timeline";
import { softwareWebGL } from "./gpu";

// WebGL cannot render on the server, so the scene loads only in the browser.
const TwinScene = dynamic(() => import("./scene"), {
  ssr: false,
  loading: () => <Skeleton className="size-full rounded-none bg-stage" />,
});

/** Samples per second of wall time at 1x: the 8-hour window plays in 12 s. */
const SAMPLES_PER_SECOND = 4;
const TICK_MS = 50;

const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

/** Faults the sandbox can inject, in plain words. */
const FAULTS: { value: string; label: string }[] = [
  { value: "none", label: "Healthy, no fault" },
  { value: "bearing_degradation", label: "Bearing wear" },
  { value: "lubrication_failure", label: "Lubrication failure" },
  { value: "cooling_degradation", label: "Cooling fouling" },
  { value: "misalignment", label: "Shaft misalignment" },
  { value: "transducer_drift", label: "Pressure transducer drift" },
  { value: "signal_dropout", label: "Signal dropout" },
];
const SEVERITIES = [
  { value: "0.4", label: "Mild" },
  { value: "0.7", label: "Moderate" },
  { value: "1", label: "Severe" },
];
const ONSETS = [0, 60, 120, 180, 240, 300, 360].map((m) => ({
  value: String(m),
  label: `From ${timeLabel(m)}`,
}));
const faultLabel = (v: string) => FAULTS.find((f) => f.value === v)?.label ?? v;

type Source = "recorded" | "simulator" | "import";
const SOURCES: { value: Source; label: string }[] = [
  { value: "recorded", label: "Recorded" },
  { value: "simulator", label: "Simulator" },
  { value: "import", label: "Import" },
];
const IMPORT_LIMIT_BYTES = 256 * 1024;
interface ImportProblem {
  row: number | null;
  column: string | null;
  message: string;
}

/** A window as CSV in the import format, so any view can become a template. */
function toCsv(samples: Series["samples"]) {
  const columns = ["minute", ...CHANNELS];
  return (
    [columns.join(","), ...samples.map((r) => columns.map((c) => r[c] ?? "").join(","))].join(
      "\n",
    ) + "\n"
  );
}
function download(name: string, text: string) {
  const url = URL.createObjectURL(new Blob([text], { type: "text/csv" }));
  const a = Object.assign(document.createElement("a"), { href: url, download: name });
  a.click();
  URL.revokeObjectURL(url);
}

const stateTone: Record<Reading["state"], Tone> = {
  nominal: "ok",
  elevated: "warn",
  over_limit: "bad",
  no_signal: "neutral",
};

function useThemeIsDark() {
  const [dark, setDark] = useState(false);
  useEffect(() => {
    const root = document.documentElement;
    const read = () => setDark(root.dataset.theme === "dark");
    read();
    const observer = new MutationObserver(read);
    observer.observe(root, { attributes: true, attributeFilter: ["data-theme"] });
    return () => observer.disconnect();
  }, []);
  return dark;
}

const noSubscription = () => () => {};

function useReducedMotion() {
  const [reduced, setReduced] = useState(false);
  useEffect(() => {
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    const read = () => setReduced(mq.matches);
    read();
    mq.addEventListener("change", read);
    return () => mq.removeEventListener("change", read);
  }, []);
  return reduced;
}

function ChannelRow({
  reading,
  component,
  active,
  onFocus,
}: {
  reading: Reading;
  component: string;
  active: boolean;
  onFocus: () => void;
}) {
  const tone = stateTone[reading.state];
  return (
    <li className="relative after:absolute after:right-0 after:bottom-0 after:left-4 after:h-px after:bg-border last:after:hidden">
      <button
        type="button"
        onClick={onFocus}
        aria-pressed={active}
        className={cn(
          "flex w-full items-center gap-3 px-4 py-3 text-left transition-colors hover:bg-black/[0.03] dark:hover:bg-white/[0.04]",
          active && "bg-accent",
        )}
      >
        <span className="grid min-w-0 flex-1">
          <span className="flex items-center gap-2 text-[15px] font-medium">
            {cap(reading.channel)}
            {tone !== "ok" && <Dot tone={tone} />}
          </span>
          <span className="truncate text-[13px] text-muted-foreground">{component}</span>
        </span>
        <span className="grid shrink-0 justify-items-end">
          <span>
            <b
              className={cn(
                "text-[22px] leading-none font-semibold tracking-[-0.02em] tabular",
                tone === "bad" && textTone.bad,
              )}
            >
              {reading.value == null ? "—" : fmtUnit(reading.value, reading.unit)}
            </b>
            <span className="ml-1 text-[13px] text-muted-foreground">{reading.unit}</span>
          </span>
          <span className="text-[12px] text-muted-foreground tabular">
            Limit {fmtUnit(reading.limit, reading.unit)}
          </span>
        </span>
      </button>
    </li>
  );
}

export default function TwinView() {
  const params = useSearchParams(),
    router = useRouter();
  const [assets, setAssets] = useState<Asset[]>([]),
    [scenarios, setScenarios] = useState<Scenario[]>([]),
    [series, setSeries] = useState<Series | null>(null),
    [t, setT] = useState(0),
    [playing, setPlaying] = useState(false),
    [speed, setSpeed] = useState("1"),
    [focus, setFocus] = useState<Channel | null>(null),
    [labels, setLabels] = useState(true),
    [error, setError] = useState(""),
    [fault, setFault] = useState("bearing_degradation"),
    [severity, setSeverity] = useState("1"),
    [onset, setOnset] = useState("180"),
    [seed, setSeed] = useState(1),
    [running, setRunning] = useState(false);
  const source: Source =
    SOURCES.find((x) => x.value === params.get("source"))?.value ?? "recorded";
  const simulator = source === "simulator";
  const sample = params.get("sample");
  const replayId = source === "recorded" ? params.get("run") : null;
  const [imported, setImported] = useState<ImportedWindow | null>(null),
    [problems, setProblems] = useState<ImportProblem[]>([]),
    [uploading, setUploading] = useState(false);
  const dark = useThemeIsDark(),
    reducedMotion = useReducedMotion(),
    // A fixed fact about this browser: nothing to subscribe to, and unknown on the server.
    softwareGl = useSyncExternalStore(noSubscription, softwareWebGL, () => false);

  useEffect(() => {
    Promise.all([api<Asset[]>("/equipment"), api<Scenario[]>("/scenarios")])
      .then(([a, s]) => {
        setAssets(a);
        setScenarios(s);
      })
      .catch((e) => setError(e.message));
  }, []);

  const asset =
    assets.find((a) => a.id === params.get("asset")) ||
    assets.find((a) => a.severity === "critical") ||
    assets[0];
  const scenarioId =
    scenarios.find(
      (s) => s.id === params.get("scenario") && s.equipment_id === asset?.id,
    )?.id || asset?.scenario_id;

  useEffect(() => {
    if (source !== "recorded" || !asset || !scenarioId) return;
    let active = true;
    setSeries(null);
    const request = replayId
      ? api<{ incident: {equipment_id: string}; window: Pick<Series, "samples" | "analysis"> | null }>(
          "/investigations/" + encodeURIComponent(replayId),
        ).then((run) => {
          if (!run.window || run.incident.equipment_id !== asset.id) throw Error("Saved readings unavailable");
          return { ...run.window, equipment_id: asset.id, units: {
            vibration: "mm/s", temperature: "°C", pressure: "bar", power: "kW", speed: "rpm",
          }};
        })
      : api<Series>(`/equipment/${asset.id}/sensors?scenario_id=${scenarioId}`);
    request
      .then((s) => {
        if (!active) return;
        setSeries(s);
        const position = sample === null ? -1 : Number(sample);
        setT(Number.isInteger(position) && position >= 0 && position < s.samples.length
          ? position : s.samples.length - 1);
        setPlaying(false);
        setFocus(null);
      })
      .catch((e) => setError(e.message));
    return () => {
      active = false;
    };
  }, [source, asset, scenarioId, replayId, sample]);

  // Ignore a late preview response if the operator changed equipment or source.
  const previewVersion = useRef(0);
  useEffect(() => {
    previewVersion.current++;
    setRunning(false);
    setUploading(false);
    setError("");
  }, [source, asset, replayId]);

  /** The preview stays separate from a saved investigation. */
  async function runSimulation(replay: boolean) {
    if (!asset) return;
    const version = ++previewVersion.current;
    setRunning(true);
    setError("");
    try {
      const w = await api<SandboxWindow>("/sandbox", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          equipment_id: asset.id,
          fault,
          severity: Number(severity),
          onset_minute: Number(onset),
          seed,
        }),
      });
      if (version !== previewVersion.current) return;
      setSeries(w);
      setFocus(null);
      // A run replays from the start so the fault can be watched as it develops.
      setT(replay ? 0 : w.samples.length - 1);
      setPlaying(replay && !reducedMotion);
    } catch (e) {
      if (version === previewVersion.current) setError(String(e));
    } finally {
      if (version === previewVersion.current) setRunning(false);
    }
  }
  // Entering the simulator, or switching asset inside it, shows that asset's result.
  useEffect(() => {
    if (simulator && asset) {
      setSeries(null);
      void runSimulation(false);
    }
    // Parameter changes wait for Run, so only the mode and asset trigger this.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [simulator, asset]);
  const sandbox = simulator && series && "sandbox_id" in series && series.equipment_id === asset?.id
    ? series as SandboxWindow : null;

  // Import shows the last file checked for this asset, or an empty stage until one is chosen.
  useEffect(() => {
    if (source !== "import") return;
    setProblems([]);
    setSeries(imported && imported.equipment_id === asset?.id ? imported : null);
    setT(0);
    setFocus(null);
    setPlaying(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [source, asset]);

  /** Send a CSV to the server for checking, then replay it. The server stores nothing. */
  async function importFile(file: File) {
    if (!asset) return;
    setProblems([]);
    setError("");
    if (file.size > IMPORT_LIMIT_BYTES) {
      setProblems([{ row: null, column: null, message: "File is larger than 256 KB" }]);
      return;
    }
    const version = ++previewVersion.current;
    setUploading(true);
    try {
      const csv = await file.text();
      const response = await fetch("/api/v1/imports/telemetry", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ equipment_id: asset.id, csv }),
      });
      const body = await response.json().catch(() => ({}));
      if (version !== previewVersion.current) return;
      if (!response.ok) {
        setProblems(
          body.problems ?? [
            { row: null, column: null, message: body.error ?? `Import failed (${response.status})` },
          ],
        );
        return;
      }
      const w: ImportedWindow = { ...body, file_name: file.name, csv };
      setImported(w);
      setSeries(w);
      setFocus(null);
      setT(0);
      setPlaying(!reducedMotion);
    } catch (e) {
      if (version === previewVersion.current) setError(String(e));
    } finally {
      if (version === previewVersion.current) setUploading(false);
    }
  }
  async function downloadTemplate() {
    if (!asset) return;
    const recorded = await api<Series>(`/equipment/${asset.id}/sensors`);
    download(`${asset.id}-template.csv`, toCsv(recorded.samples));
  }

  const samples = useMemo(() => series?.samples ?? [], [series]);
  const last = Math.max(0, samples.length - 1);

  useEffect(() => {
    if (!playing) return;
    const id = setInterval(() => {
      setT((old) => {
        const next = old + (SAMPLES_PER_SECOND * Number(speed) * TICK_MS) / 1000;
        if (next >= last) {
          setPlaying(false);
          return last;
        }
        return next;
      });
    }, TICK_MS);
    return () => clearInterval(id);
  }, [playing, speed, last]);

  const baselines = useMemo(
    () =>
      Object.fromEntries(
        CHANNELS.map((c) => [c, baselineOf(samples, c)]),
      ) as Record<Channel, number | null>,
    [samples],
  );
  const units = useMemo(() => series?.units ?? {}, [series]),
    thresholds = useMemo(() => asset?.thresholds ?? {}, [asset]);
  const minuteAt = (i: number) =>
    (samples[Math.round(i)]?.minute as number | undefined) ?? i * 10;
  const readings = useMemo(
    () => readingsAt(samples, t, thresholds, units, baselines),
    [samples, t, thresholds, units, baselines],
  );
  const worst = useMemo(
    () => worstStates(samples, thresholds, baselines),
    [samples, thresholds, baselines],
  );
  const faults = useMemo(
    () => faultsOf(samples, thresholds, units),
    [samples, thresholds, units],
  );
  const gaps = useMemo(() => gapsOf(samples), [samples]);
  const family = asset ? familyOf(asset.id) : "motor";
  const index = Math.round(t);
  const minute = minuteAt(t);
  const overLimit = CHANNELS.filter((c) => readings[c].state === "over_limit");

  function select(nextAsset: string, nextScenario?: string, next: Source = source) {
    setError("");
    const q = new URLSearchParams({ asset: nextAsset });
    if (nextScenario && next === "recorded") q.set("scenario", nextScenario);
    if (next !== "recorded") q.set("source", next);
    router.replace("/twin?" + q.toString(), { scroll: false });
  }
  function jump(i: number, channel?: Channel) {
    setPlaying(false);
    setT(Math.max(0, Math.min(last, i)));
    if (channel) setFocus(channel);
  }
  const togglePlay = useCallback(() => setPlaying((p) => !p), []);
  // Pressing play at the end of the window replays it from the start.
  useEffect(() => {
    if (playing) setT((old) => (old >= last ? 0 : old));
  }, [playing, last]);

  // Space plays and pauses; arrow keys step one sample, unless a control has focus.
  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      const el = e.target as HTMLElement;
      if (el.closest("input, textarea, select, button, a, [role=slider], [role=combobox], [role=listbox]"))
        return;
      if (e.key === " ") {
        e.preventDefault();
        togglePlay();
      } else if (e.key === "ArrowRight" || e.key === "ArrowLeft") {
        e.preventDefault();
        setPlaying(false);
        setT((old) =>
          Math.max(0, Math.min(last, Math.round(old) + (e.key === "ArrowRight" ? 1 : -1))),
        );
      }
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [togglePlay, last]);

  const description = asset
    ? `3D model of ${asset.name} ${asset.id} at ${timeLabel(minute)} into ${replayId ? "a saved investigation" : simulator ? "a simulated window" : source === "import" ? "imported data" : `scenario ${scenarioId}`}. ` +
      (overLimit.length
        ? `Above limit: ${overLimit.join(", ")}.`
        : "All measured channels within limits.")
    : "Loading equipment model";

  return (
    <>
      <PageHeader
        title={asset?.name ?? "Digital Twin"}
        detail={
          asset
            ? simulator
              ? `${asset.id} · ${asset.area} · Simulated`
              : source === "import"
                ? `${asset.id} · ${asset.area} · Imported`
                : `${asset.id} · ${asset.area} · ${replayId ? "Saved investigation" : scenarioId}`
            : "Loading…"
        }
      >
        <div className="flex w-full flex-wrap items-center gap-2 sm:w-auto">
          <Segmented
            label="Telemetry source"
            value={source}
            onChange={(v) => asset && select(asset.id, scenarioId, v as Source)}
            options={SOURCES}
          />
        <div className="grid w-full grid-cols-[1.4fr_1fr] gap-2 sm:flex sm:w-auto">
          <ChoiceSelect
            className="min-w-0 sm:w-48"
            label="Equipment"
            value={asset?.id ?? ""}
            onChange={(v) => select(v)}
            options={assets.map((a) => ({ value: a.id, label: a.name }))}
          />
          {replayId && asset && (
            <Button variant="outline" onClick={() => select(asset.id)}>Exit replay</Button>
          )}
          {source === "recorded" && !replayId && (
            <ChoiceSelect
              className="min-w-0 sm:w-32"
              label="Operating window"
              value={scenarioId ?? ""}
              onChange={(v) => asset && select(asset.id, v)}
              options={scenarios
                .filter((s) => s.equipment_id === asset?.id)
                .map((s) => ({ value: s.id, label: s.id }))}
            />
          )}
        </div>
        </div>
      </PageHeader>
      {error && (
        <p className="mb-5 text-destructive" role="alert">
          {error}
        </p>
      )}
      <div className="grid items-start gap-8 xl:grid-cols-[minmax(0,1fr)_340px]">
        <section
          aria-label="3D replay"
          data-software-gl={softwareGl || undefined}
          className="relative h-[clamp(340px,calc(100dvh-330px),760px)] overflow-hidden rounded-2xl bg-stage shadow-soft md:h-[clamp(380px,calc(100dvh-230px),540px)] xl:h-[clamp(380px,calc(100dvh-230px),760px)]"
        >
          <div role="img" aria-label={description} className="absolute inset-0">
            {series && asset ? (
              <TwinScene
                family={family}
                readings={readings}
                focus={focus}
                onFocus={setFocus}
                reducedMotion={reducedMotion}
                dark={dark}
                showLabels={labels}
              />
            ) : source === "import" ? (
              <div className="grid size-full place-items-center px-6 text-center">
                <p className="max-w-xs text-[15px] text-muted-foreground">
                  Choose a CSV file to replay your own readings on the {asset?.name.toLowerCase()}.
                </p>
              </div>
            ) : (
              <Skeleton className="size-full rounded-none bg-stage" />
            )}
          </div>
          <div className="pointer-events-none absolute inset-x-4 top-4 flex items-start justify-between gap-3">
            <span>
              {overLimit.length > 0 && (
                <Pill tone="bad" className="bg-danger-soft/90 backdrop-blur">
                  {overLimit.length === 1
                    ? `${cap(overLimit[0])} above limit`
                    : `${overLimit.length} channels above limit`}
                </Pill>
              )}
            </span>
            <span className="pointer-events-auto flex gap-1.5">
              <Button
                variant="ghost"
                size="icon-sm"
                aria-label="Download this window as CSV"
                disabled={!samples.length}
                onClick={() =>
                  download(
                    `${asset?.id ?? "window"}-${simulator ? "simulated" : source === "import" ? "imported" : replayId ? "saved" : scenarioId}.csv`,
                    toCsv(samples),
                  )
                }
                className="rounded-full bg-material backdrop-blur-xl hover:bg-material"
              >
                <Download />
              </Button>
              <Button
                variant="ghost"
                size="icon-sm"
                aria-pressed={labels}
                aria-label={labels ? "Hide labels" : "Show labels"}
                onClick={() => setLabels(!labels)}
                className="rounded-full bg-material backdrop-blur-xl hover:bg-material"
              >
                <TagIcon />
              </Button>
              <Button
                variant="ghost"
                size="icon-sm"
                aria-label="Reset camera"
                onClick={() => setFocus(null)}
                className="rounded-full bg-material backdrop-blur-xl hover:bg-material"
              >
                <RotateCcw />
              </Button>
            </span>
          </div>
          {/* Media controls float over the stage, so they never fall below the fold. */}
          <div className="absolute inset-x-3 bottom-3 rounded-2xl bg-material px-4 pt-3 pb-3 shadow-[0_8px_32px_rgb(0_0_0/0.12)] ring-1 ring-black/5 backdrop-blur-2xl backdrop-saturate-150 sm:inset-x-auto sm:left-1/2 sm:w-[min(640px,calc(100%-32px))] sm:-translate-x-1/2 dark:ring-white/10">
            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={togglePlay}
                disabled={!samples.length}
                aria-label={playing ? "Pause replay" : "Play replay"}
                className="grid size-10 shrink-0 place-items-center rounded-full bg-foreground text-background transition-transform active:scale-95 disabled:opacity-40"
              >
                {playing ? (
                  <Pause className="size-4 fill-current" />
                ) : (
                  <Play className="ml-0.5 size-4 fill-current" />
                )}
              </button>
              <span className="w-11 text-[13px] font-medium tabular">{timeLabel(minute)}</span>
              <div className="grid min-w-0 flex-1 gap-1.5">
                <Slider
                  min={0}
                  max={last}
                  step={1}
                  value={[t]}
                  onValueChange={([v]) => jump(v)}
                  className="[&_[data-slot=slider-range]]:bg-foreground [&_[data-slot=slider-thumb]]:size-3.5 [&_[data-slot=slider-thumb]]:border-0 [&_[data-slot=slider-thumb]]:shadow-[0_1px_4px_rgb(0_0_0/0.3)] [&_[data-slot=slider-track]]:h-1 [&_[data-slot=slider-track]]:bg-foreground/15"
                  thumbProps={{
                    "aria-label": "Timeline",
                    "aria-valuetext": `Elapsed ${timeLabel(minute)}`,
                  }}
                />
                <FaultTimeline
                  states={worst}
                  current={index}
                  onSelect={(i) => jump(i)}
                  label="Worst channel state per sample"
                  className="mx-[7px]"
                />
              </div>
              <span className="hidden w-11 text-right text-[13px] text-muted-foreground tabular lg:inline">
                {timeLabel(minuteAt(last))}
              </span>
              <button
                type="button"
                aria-label={`Playback speed ${speed}×, tap to change`}
                onClick={() => setSpeed(speed === "1" ? "2" : speed === "2" ? "0.5" : "1")}
                className="h-7 shrink-0 rounded-full bg-secondary px-2.5 text-[13px] font-medium tabular lg:hidden"
              >
                {speed}×
              </button>
              <Segmented
                label="Playback speed"
                value={speed}
                onChange={setSpeed}
                options={["0.5", "1", "2"].map((s) => ({ value: s, label: `${s}×` }))}
                className="hidden lg:flex"
              />
            </div>
          </div>
        </section>
        <div className="grid min-w-0 content-start gap-8">
          {source === "import" && (
            <Group title="Import">
              <div className="grid gap-4 px-4 py-4">
                <p className="text-[13px] leading-relaxed text-muted-foreground">
                  A CSV with a <b className="font-medium text-foreground">minute</b> column and
                  vibration (mm/s), temperature (°C), pressure (bar), power (kW) and speed (rpm).
                  Empty cells are missing readings. Previewing a file saves nothing. Limits are synthetic references.
                </p>
                <label className="cursor-pointer">
                  <input
                    type="file"
                    accept=".csv,text/csv"
                    className="sr-only"
                    aria-label="Choose CSV file"
                    disabled={uploading || !asset}
                    onChange={(e) => {
                      const file = e.target.files?.[0];
                      e.target.value = "";
                      if (file) void importFile(file);
                    }}
                  />
                  <span
                    className={cn(
                      "flex h-9 items-center justify-center gap-1.5 rounded-full bg-primary px-4 text-[14px] font-medium text-primary-foreground transition-opacity hover:opacity-90",
                      (uploading || !asset) && "pointer-events-none opacity-50",
                    )}
                  >
                    <FileUp className="size-4" />
                    {uploading ? "Checking…" : "Choose CSV file"}
                  </span>
                </label>
                <button
                  type="button"
                  className="text-left text-[14px] text-primary hover:underline"
                  onClick={() => void downloadTemplate()}
                >
                  Download a template for the {asset?.name.toLowerCase()}
                </button>
                {problems.length > 0 && (
                  <div role="alert" className="grid gap-1 rounded-xl bg-danger-soft px-3 py-2.5">
                    <p className="text-[13px] font-medium text-danger-text">
                      This file can’t be used yet:
                    </p>
                    <ul className="grid gap-0.5 text-[13px] text-danger-text">
                      {problems.map((p, i) => (
                        <li key={i}>
                          {p.row != null && `Row ${p.row}`}
                          {p.column && ` · ${p.column}`}
                          {(p.row != null || p.column) && ": "}
                          {p.message}
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
                {series && source === "import" && "import_id" in series && (
                  <p className="text-[12px] leading-relaxed text-muted-foreground">
                    Showing {(series as ImportedWindow).rows} readings from{" "}
                    {(series as ImportedWindow).file_name}.
                    {(series as ImportedWindow).ignored_columns.length > 0 &&
                      ` Ignored columns: ${(series as ImportedWindow).ignored_columns.join(", ")}.`}{" "}
                    Only the five channels and elapsed time are saved when you investigate.
                  </p>
                )}
              </div>
            </Group>
          )}
          {simulator && (
            <Group title="Simulator">
              <div className="grid gap-4 px-4 py-4">
                <ChoiceSelect
                  showLabel
                  label="Fault"
                  value={fault}
                  onChange={setFault}
                  options={FAULTS}
                />
                <div className="grid gap-1">
                  <span className="px-1 text-[12px] text-muted-foreground">Severity</span>
                  <Segmented
                    label="Severity"
                    value={severity}
                    onChange={setSeverity}
                    options={SEVERITIES}
                  />
                </div>
                <div className="grid grid-cols-[1fr_auto] items-end gap-2">
                  <ChoiceSelect
                    showLabel
                    label="Onset"
                    value={onset}
                    onChange={setOnset}
                    options={ONSETS}
                  />
                  <Button
                    variant="outline"
                    className="h-8 rounded-lg"
                    aria-label={`Seed ${seed}, pick another`}
                    onClick={() => setSeed(1 + Math.floor(Math.random() * 9999))}
                  >
                    <Shuffle />
                    <span className="tabular">Seed {seed}</span>
                  </Button>
                </div>
                <Button
                  className="rounded-full"
                  disabled={running || !asset}
                  onClick={() => void runSimulation(true)}
                >
                  <Play className="fill-current" />
                  {running ? "Simulating…" : "Run simulation"}
                </Button>
                {sandbox && !running && !["signal_dropout", "transducer_drift"].includes(sandbox.fault) && (
                  <Button asChild variant="outline" className="rounded-full">
                    <Link href={`/planning?equipment_id=${sandbox.equipment_id}&fault=${sandbox.fault}&severity=${sandbox.severity}&onset_minute=${sandbox.onset_minute}&seed=${sandbox.seed}`}>
                      Compare maintenance costs
                    </Link>
                  </Button>
                )}
                {sandbox && "fault" in sandbox && (
                  <p className="text-[12px] leading-relaxed text-muted-foreground">
                    {sandbox.fault === "none"
                      ? `Showing a healthy run, seed ${sandbox.seed}.`
                      : `Showing ${(
                          SEVERITIES.find((x) => Number(x.value) === sandbox.severity)?.label ??
                          `${Math.round(sandbox.severity * 100)}%`
                        ).toLowerCase()} ${faultLabel(sandbox.fault).toLowerCase()} from ${timeLabel(
                          sandbox.onset_minute,
                        )}, seed ${sandbox.seed}.`}{" "}
                    Investigators receive the readings without the fault settings.
                  </p>
                )}
              </div>
            </Group>
          )}
          {series && series.equipment_id === asset?.id && series.analysis && (
            <Group title="Trend check">
              <div className="grid gap-3 p-4">
                <p className="text-[13px] leading-relaxed text-muted-foreground">
                  Compare the first 16 readings with the final 6. Changes can appear before a limit is crossed.
                </p>
                {Object.keys(series.analysis.trends).length === 0 && (
                  <p className="text-sm">At least 22 readings with usable endpoints are needed.</p>
                )}
                {Object.entries(series.analysis.trends).map(([name, v]) => (
                  <div className="flex flex-wrap items-center justify-between gap-1 text-[13px]" key={name}>
                    <span>{cap(name)} · {v.direction}</span>
                    <span className="tabular text-muted-foreground">
                      {fmtUnit(v.reference, units[name])} to {fmtUnit(v.recent, units[name])} {units[name]}
                    </span>
                  </div>
                ))}
                {sandbox && (
                  <InvestigateWindow disabled={running} input={{
                    equipment_id: sandbox.equipment_id, fault: sandbox.fault, severity: sandbox.severity,
                    onset_minute: sandbox.onset_minute, seed: sandbox.seed,
                  }} />
                )}
                {source === "import" && series === imported && imported && (
                  <InvestigateWindow disabled={uploading || problems.length > 0}
                    input={{ equipment_id: imported.equipment_id, csv: imported.csv }} />
                )}
              </div>
            </Group>
          )}
          <Group title="Channels">
            <ul>
              {CHANNELS.map((c) => (
                <ChannelRow
                  key={c}
                  reading={readings[c]}
                  component={COMPONENTS[family][c]}
                  active={focus === c}
                  onFocus={() => setFocus(focus === c ? null : c)}
                />
              ))}
            </ul>
          </Group>
          <Group title="Events">
            <ul>
              {faults.map((f) => (
                <li
                  key={f.channel}
                  className="relative grid gap-1 px-4 py-3.5 after:absolute after:right-0 after:bottom-0 after:left-4 after:h-px after:bg-border last:after:hidden"
                >
                  <span className="flex items-center gap-2 text-[15px] font-medium">
                    <Dot tone="bad" />
                    {cap(f.channel)} exceeded {fmtUnit(f.limit, f.unit)} {f.unit}
                  </span>
                  <span className="text-[13px] leading-relaxed text-muted-foreground">
                    {COMPONENTS[family][f.channel]}. Crossed at {timeLabel(minuteAt(f.onset))}, peaked at{" "}
                    {fmtUnit(f.peak, f.unit)} {f.unit} at {timeLabel(minuteAt(f.peakIndex))}. {f.excursions} of{" "}
                    {samples.length} readings over the limit.
                  </span>
                  <span className="mt-1 flex gap-4 text-[14px]">
                    <button
                      type="button"
                      className="text-primary hover:underline"
                      onClick={() => jump(f.onset, f.channel)}
                    >
                      Jump to crossing
                    </button>
                    <button
                      type="button"
                      className="text-primary hover:underline"
                      onClick={() => jump(f.peakIndex, f.channel)}
                    >
                      Peak
                    </button>
                  </span>
                </li>
              ))}
              {gaps.map((g) => (
                <li
                  key={g.channel}
                  className="relative grid gap-1 px-4 py-3.5 after:absolute after:right-0 after:bottom-0 after:left-4 after:h-px after:bg-border last:after:hidden"
                >
                  <span className="flex items-center gap-2 text-[15px] font-medium">
                    <Dot tone="neutral" />
                    {cap(g.channel)} signal missing
                  </span>
                  <span className="text-[13px] text-muted-foreground">
                    {g.missing} of {g.total} readings are absent, so the{" "}
                    {COMPONENTS[family][g.channel].toLowerCase()} stays still.
                  </span>
                </li>
              ))}
              {series && !faults.length && !gaps.length && (
                <li className="px-4 py-3.5 text-[14px] text-muted-foreground">
                  Every channel stayed within its limit in this window.
                </li>
              )}
            </ul>
          </Group>
          <p className="px-1 text-[12px] text-muted-foreground">
            Measurements only. Diagnosis comes from an investigation. Press Space to play and the
            arrow keys to step one reading.
          </p>
        </div>
      </div>
    </>
  );
}
