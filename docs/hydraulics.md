# Hydraulic lab

## What the experiment measures

The lab asks whether the pump delivers unusually little flow given the measured pressure. It screens for internal pump leakage on a single ZeMA test rig. A deficit can have several causes. The model assumes comparable duty and approximately linear pressure losses within the sampled regime. It cannot establish a physical diagnosis or predict remaining life.

The source is [Condition monitoring of hydraulic systems](https://doi.org/10.24432/C5CW21) by Nikolai Helwig, Eliseo Pignanelli and Andreas Schütze, ZeMA, via UCI. The derived measurements are distributed under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). The archive contains 2,205 cycles of 60 seconds each. The lab includes 489 shuffled cycles from the full cooling setting. For these cases the reference uses 306 cycles from the other two cooler settings without labeled pump leakage. Reference cycles can contain other faults.

## Processing

1. Keep the 1,449 cycles marked stable. Align PS1 pressure at 100 Hz with FS1 flow at 10 Hz. Average both signals over six seconds starting at seconds 12, 22, 32, 42 and 52. This omits the initial blocked phase and the transitions between plateaus.
2. Exclude a cycle if any interval mean pressure exceeds 175 bar. This excludes 233 stable cycles, all at the weakest cooler setting. The initial unfiltered experiment missed all 320 leakage cases in the full cooling group. Inspection of the calibration data showed very low flow during elevated pressure intervals. The pressure cutoff was introduced during development. Treat all comparisons here as exploratory.
3. Fit ordinary least squares to the eligible reference intervals. Expected flow in L/min equals the fitted intercept minus the pressure loss coefficient times PS1 in bar. The coefficient is an empirical slope for this rig. Residual means measured flow minus expected flow.
4. Trigger an alarm when the mean residual across five intervals falls below the first percentile of reference cycle residuals. The baseline uses the first percentile of raw mean flow instead. Neither threshold is a manufacturer specification.
5. For scoring only, count weak and severe pump leakage as positives. Refit both methods in each split using only eligible cycles without pump leakage outside the reserved group. The raw profile stays outside the application. The operator and agents see no individual target values.

## Results and limitations

Both tests use the same 1,216 eligible cycles. Each cycle appears once in each test. Counts across the two tests must not be added.

**With one cooler setting reserved at a time**, both methods detected 741 of 741 labeled leakage cycles and raised 146 false alarms among 475 cycles without leakage. All 146 occurred at 3% cooling, where no eligible negative cycle was correctly classified.

**With one accumulator pressure reserved at a time**, calibration spans all cooler settings. Both methods detected 741 of 741 leakage cycles. The pressure model raised 12 false alarms among 475 negative cycles. The raw flow alarm raised 13. A difference of one case offers little evidence of a general advantage.

These tests compare detectors. They do not measure the accuracy of generated agent reports. Adjacent cycles can be correlated. There is no independent machine or site in this dataset. Before use on another machine, collect representative operating conditions, validate the pressure range and test prospectively on independent equipment.

## Adaptive calibration

Choose **Adaptive** in the hydraulic lab to adjust the reference for the observed operating temperature. The result uses the accumulator split, which keeps all cycles at the current accumulator setting out of the reference. The original fixed view uses the cooler split. Use the accumulator validation results to compare both methods on the same groups.

Average TS1 temperature over the same five intervals as pressure and flow. Take up to 60 eligible reference cycles nearest to that temperature within 2 °C. Require at least 20 matches. The reference bank uses only cycles labeled free of pump leakage from other accumulator settings. Add their median residual to the intercept. Recenter the local first percentile and retain whichever limit allows the larger deficit. A small local sample therefore cannot tighten the original tolerance. The current flow measurement never updates its own reference.

Across the four reserved accumulator settings the fixed model detected 741 of 741 leakage cycles with 12 false alarms among 475 negative cycles. The adaptive model detected 740 with zero false alarms. All 1,216 eligible cycles had sufficient temperature support. The missed case occurred at 130 bar. The initial local percentile alone produced 15 false alarms, which motivated the tolerance rule. This comparison informed development and needs independent replication. Fixed mode remains the default.

An investigation records the selected analysis and the report link restores the calibration mode. The agent sees the calibration summary and the measured values. The reference bank and evaluation labels stay outside the agent context.

## Reproduction

Download the original [UCI archive](https://archive.ics.uci.edu/static/public/447/condition+monitoring+of+hydraulic+systems.zip) outside the repository. From the repository root run

```sh
cd backend
PYTHONPATH=src uv run python -m forgemind.evaluation.hydraulics /path/to/rig.zip
```

The builder verifies the archive digest, prints each evaluation and regenerates `datasets/hydraulics.json`. Restart the API to load a rebuilt file. The bundled data is sufficient for offline use.

## Other telemetry

The simulator and CSV workflow use a separate trend check. The first 16 samples and final six must be disjoint. A channel with missing values in either group has no estimate. A change must exceed both three baseline standard deviations and a fixed floor in native units. The floors are 0.35 mm/s, 5 °C, 0.5 bar, 2 kW and 15 rpm. These are exploratory defaults. Operating changes and an already abnormal baseline can distort the comparison. The offline workflow abstains on incomplete windows. The hydraulic model applies only to the experimental rig.
