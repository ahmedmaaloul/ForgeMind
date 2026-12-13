# Prognostics

Open **Prognostics** and select an engine. The slider changes the last cycle visible to the model. The projection begins at that cycle. The estimated remaining life and its bounds are in operating cycles. The CSV separates observed and projected values, with the last observation shared as the starting point of the forecast.

## Scope

This experiment uses the [NASA Ames PCoE turbofan degradation simulation](https://doi.org/10.5281/zenodo.15346912), subset FD001. [NASA describes](https://data.nasa.gov/dataset/cmapss-jet-engine-simulated-data) a single operating condition with compressor degradation. Training histories end in failure. Test histories stop earlier. The official remaining life values are used only by the evaluator. NASA credits A. Saxena, K. Goebel, D. Simon and N. Eklund for the simulation study.

The application bundles derived indices, reference trajectories and aggregate evaluation statistics. The original sensor files and test answers stay outside the application. No network request or model service is required for forecasts.

This model has no field validation. It cannot infer hours, schedule inspections or determine the useful life of an unrelated asset. The hydraulic cycles are separate experiments. Their display order conveys no aging information.

## Algorithm

1. Use training engines 1 through 75 for feature scaling and matching. Reserve training engines 76 through 100 for uncertainty calibration. Keep the 100 official test engines separate.
2. Use sensors 2, 3, 4, 7, 11, 12, 15, 17, 20 and 21. For each sensor map its mean across the first 15 cycles of the reference engines to zero and its mean over the final ten cycles to 100. Average the ten scaled values. This dimensionless index can be negative or exceed 100. It is not a percentage of life consumed.
3. In adaptive mode subtract 60% of the individual engine's mean index over its first 15 cycles. This partial correction allows for manufacturing variation. Freeze the adjustment to avoid learning away later damage. Fleet mode uses zero correction. Apply the same preprocessing to each reference and query. Each displayed point averages ten readings ending at that cycle.
4. Require at least 30 observed cycles. Compare index values at the current cycle and five and ten cycles earlier. Sum squared differences using weights 1, 0.5 and 0.25, then multiply the age difference by 0.075 and add the square of that product. Find one best position per reference engine, excluding its final cycle. Keep the 15 closest engines.
5. The median of their remaining cycles gives the point estimate. To project degradation, align the matched paths by fraction of their remaining lifetime. At each step add the median change from the aligned reference paths to the last observed index. The endpoint follows the predicted lifetime. It is not a crossing of a fixed index threshold.
6. For each of 25 calibration engines, draw one cutoff uniformly from cycle 30 through the penultimate cycle with seed 73021. Divide the absolute lifetime error by the greater of 30 and the predicted remaining cycles. Use the 21st smallest score for an 80% target. Multiply by the same scale for a query, round the margin up and clip the lower bound at zero.

The feature selection, correction fraction, matching weights and neighborhood size are engineering choices. The first interval experiment using a constant absolute margin was overly wide. The relative interval was adopted after inspecting those results. Treat the observed coverage as exploratory. A small calibration sample and a different distribution of observation cutoffs limit the interpretation of individual ranges.

## Validation

At each of the 100 official test endpoints, adaptive calibration had mean absolute error 15.05 cycles and root mean square error 20.49. The fleet model scored 18.59 and 25.16 respectively. The age baseline subtracts elapsed cycles from the median lifetime of the 75 reference engines with a minimum prediction of zero. It scored 30.88 cycles of mean absolute error.

Adaptive ranges covered 93 of the 100 test outcomes and fleet ranges covered 83. These are aggregate counts at the final observations. They provide no assurance about an individual earlier cycle.

To test degradation forecasting, remove the final ten readings from each history. Keep cases with at least 30 earlier readings and a forecast spanning at least ten cycles. Across 96 eligible histories, mean absolute index errors were 3.12 points with adaptive calibration and 3.65 with fleet calibration. Carrying the last observed value forward gave 6.77 points. This test measures an index prediction, separately from lifetime error.

## Reproduction

Download [CMAPSSData.zip](https://zenodo.org/records/15346912/files/CMAPSSData.zip?download=1) outside the repository. From the repository root run

```sh
cd backend
PYTHONPATH=src uv run python -m forgemind.evaluation.prognostics /path/to/CMAPSSData.zip
```

The evaluator verifies the archive digest and rebuilds `datasets/prognostics.json`. Restart the API after changing a bundled dataset.

`GET /api/v1/prognostics/24?cycle=100&mode=adaptive` returns the forecast through the chosen observation point and aggregate validation results. Omit the cycle to use the latest reading. The response includes the available history length for navigation. Matching receives only the selected prefix.
