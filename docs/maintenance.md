# Maintenance history and industrial validation

Open **Planning** and select **Industrial validation**. Select a turbine or the entire farm, then compare the median and mean durations with the most recent stop of the same type. Export evidence to see each stop and its estimate.

## Field benchmark

The source is [Kelmarsh wind farm data, version 4](https://doi.org/10.5281/zenodo.16807551) by Charlie Plumley and Roberta Takeuchi, released by Cubico Sustainable Investments Ltd under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). The [derived CSV](../datasets/kelmarsh.csv) retains selected intervals, normalizes labels and timestamps and adds source references. This attribution applies to that data separately from the project code license.

The 2017 and 2018 archives cover six Senvion MM92 turbines at one UK site. The twelve status logs contain 119,095 rows, including 1,566 stops. Of these, 493 have the IEC category Scheduled Maintenance or Forced outage. Other stop categories, warnings and operating states are outside this comparison. Both archive checksums match the published values. All selected durations agree with the source timestamps to the second. There are no duplicate identifiers, overlapping selected intervals on a turbine or intervals spanning the year boundary.

The unit is one recorded stop. Several stops can belong to a single job. A forced outage does not establish a repair or component failure. All 493 costs are unknown. ForgeMind keeps this benchmark separate from the simulation assumptions.

### What the test found

The estimates use the 269 eligible stops in 2017. The test uses all 224 eligible stops in 2018. With all assets selected, each type shares one estimate across the six turbines.

| Stop type | Prior stops | Test stops | Median error¹ | Average error¹ | Last value error¹ | Recorded hours |
| :--- | ---: | ---: | ---: | ---: | ---: | ---: |
| Scheduled maintenance | 147 | 128 | 1.31 h | 1.34 h | 1.28 h | 228.69 |
| Forced outage | 122 | 96 | 0.82 h | 1.69 h | 0.83 h | 88.29 |

¹ Each error is the mean absolute difference per test stop for the named estimator.

The last observed scheduled duration performed slightly better than the median. The median for forced outages was close to the last value on individual errors, yet its estimated total was only 17.28 hours. The average projected 145.87 hours. One KEL05 outage on 3 January 2018 accounted for 39.08 hours. Large misses matter for budgeting. The data do not establish which repair or intervention would have prevented them.

The estimates condition on the observed stop type and use the observed count to calculate totals. This backtest does not measure failure timing, remaining useful life, cost savings or the causal effect of reducing load. The estimates have no demonstrated transfer to other sites.

## Reproduce the benchmark

Download `Kelmarsh_SCADA_2017_3083.zip` and `Kelmarsh_SCADA_2018_3084.zip` from the linked record. With the backend environment active, run the following from the backend directory.

```sh
PYTHONPATH=src python -m forgemind.evaluation.kelmarsh /path/to/archives
pytest tests/test_kelmarsh.py
```

The [extractor](../backend/src/forgemind/evaluation/kelmarsh.py) checks the archives, selects Stop rows by IEC category, verifies elapsed seconds and validates the resulting file. Each identifier gives turbine, archive year and original status file line number. For example, K5.2018.11 refers to turbine 5, year 2018, line 11. The [evaluation code](../backend/src/forgemind/evaluation/kelmarsh.py) rounds per stop estimates to four decimals in hours before scoring.

The local API returns the file digest, date range, pooled and individual turbine metrics and the partition assigned to each event at `GET /api/v1/maintenance/kelmarsh`.
