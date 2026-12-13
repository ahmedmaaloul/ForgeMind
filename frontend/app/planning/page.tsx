"use client";
import { Suspense, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Download, RotateCcw } from "lucide-react";
import { api } from "@/lib/api";
import { Group, PageHeader, Segmented } from "@/components/common";
import { Button } from "@/components/ui/button";
import { motorExample, exportComparison, type Report } from "./model";
import Results from "./results";
import HistoryView from "./history";

function Field({
  name,
  label,
  initial,
  min = 0,
  max,
  step = "any",
}: {
  name: string;
  label: string;
  initial: number;
  min?: number;
  max: number;
  step?: string;
}) {
  return (
    <label className="flex items-center justify-between gap-2 text-sm">
      {label}
      <input
        required
        name={name}
        type="number"
        defaultValue={initial}
        min={min}
        max={max}
        step={step}
        className="h-9 w-[104px] shrink-0 rounded-lg border border-input bg-card px-2 text-right tabular invalid:border-danger focus:ring-2 focus:ring-ring focus:outline-none"
      />
    </label>
  );
}

function Planner() {
  const params = useSearchParams();
  const [kind, setKind] = useState(
    params.get("kind") === "engine" ? "engine" : "twin",
  );
  const [view, setView] = useState(
    params.get("view") === "history" ? "history" : "scenarios",
  );
  const [opened, setOpened] = useState(view === "history");
  const initialCase = params.get("case");
  const [selected, select] = useState<string>(
    initialCase === "early" || initialCase === "late" ? initialCase : "central",
  );
  const [report, setReport] = useState<Report | null>(null);
  const [pending, setPending] = useState(true);
  const [error, setError] = useState("");
  const [revision, update] = useState(0);
  const form = useRef<HTMLFormElement>(null);
  const twin = kind === "twin";
  const fault = params.get("fault") ?? motorExample.source.fault;
  function refresh() {
    setPending(true);
    setError("");
    update((v) => v + 1);
  }
  useEffect(() => {
    const fields = form.current!;
    const invalid = fields.querySelector<HTMLInputElement>("input:invalid");
    if (invalid) {
      setError(
        invalid.labels?.[0].textContent + " · " + invalid.validationMessage,
      );
      return;
    }
    const { energy_rate, daily_wear, cycles_per_day, ...values } =
      Object.fromEntries(
        Array.from(new FormData(fields), ([k, v]) => [k, Number(v)]),
      );
    if (values.service_hour >= values.days * 24) {
      setError(`Choose a service hour from 0 to ${24 * values.days - 1}.`);
      return;
    }
    const source = twin
      ? {
          kind,
          equipment_id:
            params.get("equipment_id") ?? motorExample.source.equipment_id,
          fault,
          severity: Number(
            params.get("severity") ?? motorExample.source.severity,
          ),
          onset_minute: Number(
            params.get("onset_minute") ?? motorExample.source.onset_minute,
          ),
          seed: Number(params.get("seed") ?? motorExample.source.seed),
          energy_rate,
          daily_wear: daily_wear ?? 0,
        }
      : {
          kind,
          engine: Number(params.get("engine") ?? 24),
          cycle: params.has("cycle") ? Number(params.get("cycle")) : null,
          mode: params.get("mode") ?? "adaptive",
          cycles_per_day,
        };
    const controller = new AbortController();
    const timer = setTimeout(() => {
      api<Report>("/planning", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ source, ...values }),
        signal: controller.signal,
      })
        .then((result) => {
          if (!controller.signal.aborted) {
            setReport(result);
            setPending(false);
          }
        })
        .catch((e) => {
          if (!controller.signal.aborted) setError(e.message);
        });
    }, 150);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [params, revision, twin, kind, fault]);
  return (
    <>
      <PageHeader
        title="Maintenance planning"
        detail={
          view === "history"
            ? "Test 2017 downtime estimates against 2018 turbine records."
            : "Compare operating strategies and costs in euros."
        }
      >
        <Segmented
          label="Planning view"
          value={view}
          onChange={(v) => {
            setView(v);
            setOpened(true);
          }}
          options={[
            { value: "scenarios", label: "Scenarios" },
            { value: "history", label: "Industrial validation" },
          ]}
        />
      </PageHeader>
      {opened && (
        <div hidden={view !== "history"}>
          <HistoryView />
        </div>
      )}
      <div hidden={view !== "scenarios"}>
        <div className="mb-5 flex flex-wrap items-center gap-3">
          <Segmented
            label="Simulation source"
            value={kind}
            onChange={(v) => {
              setKind(v);
              refresh();
            }}
            options={[
              { value: "twin", label: "Digital twin" },
              { value: "engine", label: "Engine forecast" },
            ]}
          />
          <Button
            className="rounded-full"
            variant="outline"
            disabled={pending || !report}
            onClick={() => report && exportComparison(report)}
          >
            <Download /> Export CSV
          </Button>
          <a
            className="text-sm font-medium text-primary xl:hidden"
            href="#assumptions"
          >
            Edit assumptions
          </a>
        </div>
        <div className="grid min-w-0 items-start gap-6 xl:grid-cols-[minmax(0,1fr)_340px]">
          <div
            id="comparison"
            className="relative min-w-0 scroll-mt-16"
            aria-busy={pending && !error}
          >
            {error ? (
              <div
                role="alert"
                className={`rounded-2xl bg-card p-5 text-sm ${report ? "absolute inset-x-0" : ""}`}
              >
                {error}{" "}
                <Button variant="link" onClick={refresh}>
                  Retry
                </Button>{" "}
                <Link className="text-primary" href="/planning">
                  Open example
                </Link>
              </div>
            ) : null}
            {report ? (
              <div
                inert={pending}
                className={error ? "invisible" : pending ? "opacity-40" : ""}
              >
                <Results report={report} selected={selected} select={select} />
              </div>
            ) : (
              !error && (
                <p
                  role="status"
                  className="min-h-72 rounded-2xl bg-card p-6 text-muted-foreground"
                >
                  Comparing strategies…
                </p>
              )
            )}
          </div>
          <form
            id="assumptions"
            ref={form}
            onSubmit={(e) => e.preventDefault()}
            onChange={refresh}
            className="grid min-w-0 scroll-mt-16 content-start gap-6"
          >
            <Group>
              <div className="grid gap-3 p-5">
                <div className="mb-1 flex items-center justify-between">
                  <h2 className="text-lg font-semibold">Assumptions</h2>
                  <Button
                    size="sm"
                    type="button"
                    onClick={() => {
                      form.current?.reset();
                      refresh();
                    }}
                    variant="ghost"
                    className="text-primary"
                  >
                    <RotateCcw />
                    Reset
                  </Button>
                </div>
                {error && <p className="text-sm text-danger-text">{error}</p>}
                <Field
                  label="Days to compare"
                  name="days"
                  initial={motorExample.days}
                  min={1}
                  max={30}
                  step="1"
                />
                <Field
                  label={twin ? "Load reduction (%)" : "Usage reduction (%)"}
                  name="reduction"
                  initial={motorExample.reduction}
                  max={50}
                />
                <Field
                  label="Service after (h)"
                  name="service_hour"
                  initial={motorExample.service_hour}
                  max={719}
                  step="1"
                />
                {twin ? (
                  fault !== "none" && (
                    <Field
                      key="wear"
                      label="Fault points per day"
                      name="daily_wear"
                      initial={motorExample.source.daily_wear}
                      max={100}
                    />
                  )
                ) : (
                  <Field
                    key="cycles"
                    label="Cycles per day"
                    name="cycles_per_day"
                    initial={4}
                    min={0.1}
                    max={100}
                  />
                )}
                <h3 className="mt-2 border-t pt-4 font-semibold">Production</h3>
                <Field
                  label="Margin per hour (€)"
                  name="margin_per_hour"
                  initial={motorExample.margin_per_hour}
                  max={1e7}
                />
                {twin && (
                  <Field
                    label="Price per kWh (€)"
                    name="energy_rate"
                    initial={motorExample.source.energy_rate}
                    max={100}
                  />
                )}
                <h3 className="mt-2 border-t pt-4 font-semibold">
                  Planned service
                </h3>
                <Field
                  label="Service cost (€)"
                  name="planned_cost"
                  initial={motorExample.planned_cost}
                  max={1e8}
                />
                <Field
                  label="Service downtime (h)"
                  name="planned_hours"
                  initial={motorExample.planned_hours}
                  max={720}
                />
                <h3 className="mt-2 border-t pt-4 font-semibold">
                  Unexpected repair
                </h3>
                <Field
                  label="Repair cost (€)"
                  name="repair_cost"
                  initial={motorExample.repair_cost}
                  max={1e8}
                />
                <Field
                  label="Repair downtime (h)"
                  name="repair_hours"
                  initial={motorExample.repair_hours}
                  max={720}
                />
                <p className="mt-1 text-[13px] leading-relaxed text-muted-foreground">
                  Include parts and labor in each service or repair cost. Enter
                  margin before {twin ? "electricity and " : ""}maintenance
                  expenses.
                </p>
              </div>
            </Group>
            <a
              href="#comparison"
              className="text-sm font-medium text-primary xl:hidden"
            >
              View comparison
            </a>
            <Group title="Model limits">
              <div className="grid gap-3 p-5 text-sm leading-relaxed">
                <p>
                  {twin
                    ? "Fault severity grows with the square of load. Fast growth doubles the daily rate and slow growth halves it. A repair starts at 100% severity. These are simulation assumptions."
                    : "The three cases use the lower estimate, median and upper estimate from NASA FD001. Reduced usage spreads the same remaining cycles over more time. Energy costs are excluded."}
                </p>
                <p>
                  One intervention restores full output for the rest of the
                  window. A repair at or before the scheduled hour replaces
                  service. Only downtime within the window counts.
                </p>
                <p>
                  These estimates are for exploration. No work is scheduled.
                </p>
                <Link
                  href={
                    twin
                      ? "/twin?source=simulator&asset=" +
                        encodeURIComponent(
                          params.get("equipment_id") ??
                            motorExample.source.equipment_id,
                        )
                      : "/prognostics"
                  }
                  className="font-medium text-primary hover:underline"
                >
                  {twin ? "Open Digital Twin" : "Open Prognostics"}
                </Link>
              </div>
            </Group>
          </form>
        </div>
      </div>
    </>
  );
}

function Content() {
  const params = useSearchParams();
  return <Planner key={params.toString()} />;
}
export default function Page() {
  return (
    <Suspense>
      <Content />
    </Suspense>
  );
}
