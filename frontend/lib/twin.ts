/**
 * Pure replay logic for the digital twin. Nothing here imports three.js, so the
 * same readings drive the 3D scene, the text readouts and any future tests.
 */
export const CHANNELS = [
  "vibration",
  "temperature",
  "pressure",
  "power",
  "speed",
] as const;
export type Channel = (typeof CHANNELS)[number];

export type Sample = Record<string, number | null>;

export type ReadingState = "nominal" | "elevated" | "over_limit" | "no_signal";

export interface Reading {
  channel: Channel;
  value: number | null;
  /** 0 at the baseline, 1 at the operating limit. See stress(). */
  stress: number;
  state: ReadingState;
  baseline: number | null;
  limit: number;
  unit: string;
}

export interface Fault {
  channel: Channel;
  /** Sample index of the first reading above the limit. */
  onset: number;
  /** Sample index of the highest reading. */
  peakIndex: number;
  peak: number;
  excursions: number;
  limit: number;
  unit: string;
}

export interface Gap {
  channel: Channel;
  missing: number;
  total: number;
}

/** The backend treats the first 16 readings as the baseline population. */
export const BASELINE_SAMPLES = 16;

export function baselineOf(samples: Sample[], channel: Channel) {
  const values = samples
    .slice(0, BASELINE_SAMPLES)
    .flatMap((s) => (s[channel] == null ? [] : [s[channel] as number]));
  return values.length
    ? values.reduce((a, b) => a + b, 0) / values.length
    : null;
}

/**
 * Normalise a reading between its baseline and its operating limit.
 * Every visual cue in the twin (heat colour, shake amplitude, glow, pulse rate)
 * reads this number, so its shape decides what an operator notices first.
 */
export function stress(value: number, baseline: number, limit: number): number {
  if (baseline >= limit) return value >= limit ? value / limit : 0;
  if (value <= baseline) return 0;
  return (value - baseline) / (limit - baseline);
}

/** Linear interpolation between neighbouring samples for smooth playback. */
export function valueAt(
  samples: Sample[],
  t: number,
  channel: Channel,
): number | null {
  if (!samples.length) return null;
  const i = Math.max(0, Math.min(samples.length - 1, Math.floor(t)));
  const j = Math.min(samples.length - 1, i + 1);
  const a = samples[i][channel],
    b = samples[j][channel];
  if (a == null || b == null) {
    const nearest = samples[Math.round(Math.min(t, samples.length - 1))];
    return nearest?.[channel] ?? null;
  }
  return a + (b - a) * (t - i);
}

export function readingsAt(
  samples: Sample[],
  t: number,
  thresholds: Record<string, number>,
  units: Record<string, string>,
  baselines: Record<Channel, number | null>,
): Record<Channel, Reading> {
  return Object.fromEntries(
    CHANNELS.map((channel) => {
      const value = valueAt(samples, t, channel),
        limit = thresholds[channel],
        baseline = baselines[channel];
      const s =
        value == null ? 0 : stress(value, baseline ?? limit, limit);
      const state: ReadingState =
        value == null
          ? "no_signal"
          : value > limit
            ? "over_limit"
            : s >= 0.6
              ? "elevated"
              : "nominal";
      return [
        channel,
        {
          channel,
          value,
          stress: s,
          state,
          baseline,
          limit,
          unit: units[channel] ?? "",
        },
      ];
    }),
  ) as Record<Channel, Reading>;
}

/** State of one channel at every sample, for the 48-cell sample strips. */
export function channelStates(
  samples: Sample[],
  channel: Channel,
  limit: number,
  baseline: number | null,
): ReadingState[] {
  return samples.map((s) => {
    const v = s[channel];
    if (v == null) return "no_signal";
    if (v > limit) return "over_limit";
    if (baseline != null && stress(v, baseline, limit) >= 0.6) return "elevated";
    return "nominal";
  });
}

const severity: Record<ReadingState, number> = {
  no_signal: 0,
  nominal: 1,
  elevated: 2,
  over_limit: 3,
};
/** Worst state across all channels at every sample. */
export function worstStates(
  samples: Sample[],
  thresholds: Record<string, number>,
  baselines: Record<Channel, number | null>,
): ReadingState[] {
  const per = CHANNELS.map((c) =>
    channelStates(samples, c, thresholds[c], baselines[c]),
  );
  return samples.map((_, i) =>
    per.reduce<ReadingState>(
      (worst, states) =>
        severity[states[i]] > severity[worst] ? states[i] : worst,
      "no_signal",
    ),
  );
}

/** Limit excursions per channel, matching how the sensor agent counts them. */
export function faultsOf(
  samples: Sample[],
  thresholds: Record<string, number>,
  units: Record<string, string>,
): Fault[] {
  return CHANNELS.flatMap((channel) => {
    const limit = thresholds[channel];
    let onset = -1,
      peakIndex = -1,
      peak = -Infinity,
      excursions = 0;
    samples.forEach((s, i) => {
      const v = s[channel];
      if (v == null) return;
      if (v > peak) {
        peak = v;
        peakIndex = i;
      }
      if (v > limit) {
        excursions++;
        if (onset < 0) onset = i;
      }
    });
    return excursions
      ? [{ channel, onset, peakIndex, peak, excursions, limit, unit: units[channel] ?? "" }]
      : [];
  });
}

export function gapsOf(samples: Sample[]): Gap[] {
  return CHANNELS.flatMap((channel) => {
    const missing = samples.filter((s) => s[channel] == null).length;
    return missing ? [{ channel, missing, total: samples.length }] : [];
  });
}

/** Equipment families recognised from the asset ID prefix. */
export type Family = "motor" | "pump" | "compressor" | "bearing" | "cooling";
export function familyOf(assetId: string): Family {
  const prefix = assetId.slice(0, 3);
  return (
    (
      {
        MTR: "motor",
        PMP: "pump",
        CMP: "compressor",
        BRG: "bearing",
        CLG: "cooling",
      } as const
    )[prefix] ?? "motor"
  );
}

/** Which physical component each channel is measured on, per family. */
export const COMPONENTS: Record<Family, Record<Channel, string>> = {
  motor: {
    vibration: "Drive-end bearing",
    temperature: "Stator housing",
    pressure: "Lube oil line",
    power: "Terminal box",
    speed: "Output shaft",
  },
  pump: {
    vibration: "Pump bearing housing",
    temperature: "Motor housing",
    pressure: "Discharge line",
    power: "Terminal box",
    speed: "Coupling",
  },
  compressor: {
    vibration: "Compressor block",
    temperature: "Cylinder heads",
    pressure: "Receiver tank",
    power: "Terminal box",
    speed: "Flywheel",
  },
  bearing: {
    vibration: "Drive-end pillow block",
    temperature: "Non-drive-end pillow block",
    pressure: "Lube oil line",
    power: "Drive motor",
    speed: "Rotor",
  },
  cooling: {
    vibration: "Fan hub",
    temperature: "Heat exchanger core",
    pressure: "Coolant loop",
    power: "Control cabinet",
    speed: "Cooling fans",
  },
};

export const timeLabel = (minute: number) =>
  String(Math.floor(minute / 60)).padStart(2, "0") +
  ":" +
  String(Math.round(minute % 60)).padStart(2, "0");
