# Evaluation protocol

The seed is 73021. Each case contains 48 ten-minute samples from a five-channel test rig. Twenty-five windows cover ten operating signatures across the fleet. Cases repeat signatures at different noise levels and equipment thresholds. The first N case IDs are used for a partial benchmark, so small subsets are order-sensitive.

Run each selected mode on the same cases and repetitions with the same model, critic model, price table and ceilings. Each run receives a fresh state. SQLite is in memory for the benchmark. Timing excludes human waiting and includes persistence and the approval checkpoint. An accepted diagnosis awaiting review counts as a completed diagnostic task. Benchmarks never approve a ticket.

| Metric | Definition |
| --- | --- |
| Root-cause identification | The first K ranked cause codes must match the expected set, where K is the number of expected causes. Failed runs score zero. |
| Task completion and failure | Fraction of attempted runs with a completed report or a report awaiting human review, and its complement. |
| Evidence reference validity | Fraction of cited IDs present in the investigation ledger, averaged across runs with citations. This measures reference integrity. |
| Unsupported claim rate | Fraction of ranked, coded hypotheses whose cited evidence fails the evaluator's cause-specific support predicate. This proxy covers coded hypotheses. Free-form prose still needs review. |
| Contradiction detection | Fraction of labeled conflicting cases with a recorded contradiction. This measures presence and does not score the quality of its wording. |
| Abstention accuracy | Agreement between the expected abstention label and the critic's insufficient-evidence verdict across all attempted cases. A failure scores zero. |
| Latency | Median and linearly interpolated 95th percentile of elapsed active workflow milliseconds. |
| Usage and cost | Mean returned total tokens and estimated USD per completed measurement. Unavailable inputs stay null in JSON and blank in CSV. |
| Tool calls | Mean dispatched local calls, including specialist delegation in manager mode. Benchmarking ends before an approved ticket call. |

Each results file records the model, mode, mock flag, case and repetition. Group-level averages omit unavailable measurements. The API returns empty arrays when no results file exists. One repetition cannot estimate model variability. Run additional repetitions with a live model and a representative held-out dataset before drawing comparative conclusions.
