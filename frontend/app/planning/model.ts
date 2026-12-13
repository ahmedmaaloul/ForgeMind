import { downloadText } from "./history-model";
export const names = {
  continue: "Continue",
  reduce: "Reduce output",
  service: "Planned service",
  bridge: "Reduce until service",
};

export const components = {
  service: ["Service or repair", "bg-primary"],
  outage: ["Downtime", "bg-[#8794be]"],
  reduced_output: ["Reduced output", "bg-[#dca254]"],
  electricity: ["Electricity", "bg-[#86ced1]"],
} as const;

export interface Option {
  strategy: keyof typeof names;
  event: "none" | "repair" | "planned";
  hour: number | null;
  downtime: number;
  lost_hours: number;
  costs: Record<keyof typeof components, number>;
  total: number;
  savings: number;
  break_even_eur: number | null;
  kwh?: number;
  peak_c?: number;
  end_c?: number;
  end_severity?: number;
  cycles?: number;
}

export interface Scenario {
  name: string;
  remaining: number;
  rate_per_day: number;
  start_c: number | null;
  rows: Option[];
}

interface Twin {
  kind: "twin";
  equipment_id: string;
  fault: string;
  severity: number;
  seed: number;
  onset_minute: number;
  energy_rate: number;
  daily_wear: number;
}

interface Engine {
  kind: "engine";
  engine: number;
  cycle: number;
  mode: string;
  cycles_per_day: number;
}

export interface Report {
  inputs: {
    source: Twin | Engine;
    days: number;
    reduction: number;
    service_hour: number;
    margin_per_hour: number;
    planned_cost: number;
    repair_cost: number;
    planned_hours: number;
    repair_hours: number;
  };
  cases: Scenario[];
}

export function exportComparison(report: Report) {
  const { source, ...inputs } = report.inputs;
  // All fields are bounded numbers, fixed enums or validated equipment codes.
  const rows = report.cases.flatMap(({ rows, name, ...scenario }) =>
    rows.map(({ costs, ...option }) => ({
      ...source,
      ...inputs,
      case: name,
      ...scenario,
      ...option,
      service_eur: costs.service,
      outage_eur: costs.outage,
      reduced_output_eur: costs.reduced_output,
      electricity_eur: costs.electricity,
    })),
  );
  const csv = [Object.keys(rows[0]), ...rows.map(Object.values)]
    .map((row) => row.join(","))
    .join("\n");
  const file =
    source.kind === "engine"
      ? `FD001_${source.engine}_${source.cycle}`
      : source.equipment_id;
  downloadText(`planning_${file}.csv`, csv);
}

export const motorExample = {
  source: {
    kind: "twin",
    equipment_id: "MTR-101",
    fault: "bearing_degradation",
    severity: 0.7,
    seed: 1,
    onset_minute: 180,
    daily_wear: 5,
    energy_rate: 0.18,
  },
  days: 7,
  service_hour: 96,
  reduction: 15,
  planned_hours: 4,
  planned_cost: 1200,
  repair_hours: 18,
  repair_cost: 6000,
  margin_per_hour: 250,
} as const;
