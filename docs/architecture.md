# Architecture

## Ownership

The FastAPI composition root creates the catalog, SQLite store and engine at startup. API handlers use the application runtime and its AgentEngine protocol. Domain and API contracts contain no provider types. The SDK adapter builds a new harness for each investigation. A specialist tool closes over a validated case scope. Only the evaluator opens the expected-outcomes file.

The supervisor produces typed plans and diagnoses. Each specialist has an allowlist of tools. For parallel execution, TaskGroup cancels sibling jobs on failure. Findings join after completion. Short synchronous ledger changes and SQLite transactions run without an intervening await. Nested manager calls validate their specialist's references before exposing results. Tool admission happens inside the dispatched capability, before its operation.

## State and recovery

SQLite stores a public investigation snapshot, a private serialized SDK checkpoint and a monotonically ordered event journal. A snapshot and corresponding event commit in one transaction. A conditional status update claims an approval before asynchronous restoration. The first accepted decision binds subsequent retries. The ticket identity is derived from the investigation ID, making repeated acceptance idempotent. The original checkpoint survives interrupted resumption. The next worker restores the waiting state and allows the same decision to resume.

The API serves one process. Run multiple browser clients against this process. Starting a second worker on the same database violates the recovery ownership assumption. A future job queue would require leases and durable work scheduling.

## Data and safety

The seeded generator emits sampled telemetry, service history, equipment limits, reference documents and a separate answer file. Channel limits are synthetic upper limits. The first 16 readings form the baseline for population deviations. Excursion counts use all available samples; correlations use pairwise complete readings and require nonzero variance. Missing and constant signals yield unavailable statistics where appropriate.

A separate sandbox simulator in `forgemind.simulation` generates a window on request from coupled physical models with injectable faults. It imports nothing from the agent SDK and stores nothing. An explicit investigation can save the readings separately from the benchmark corpus.

`POST /api/v1/investigations/window` accepts a nested `window` containing simulator settings, an equipment ID and CSV, or a hydraulic cycle number. It resolves the measurements on the server. It persists numeric samples and analysis on the individual run. No fault selection, raw CSV, filename, ignored columns or target labels enter the agent packet. Model history is limited to 24 samples for custom telemetry. Service records are unavailable. The same saved window restores the tool scope at approval. Live mode requires explicit `allow_live` consent for this endpoint.

The [hydraulic lab](hydraulics.md) uses its own pressure and flow evidence. The offline bundle contains shuffled measurements, aggregate detector results and calibration references.

[Prognostics](prognostics.md) computes remaining life directly from a selected prefix of a simulated engine history. Reference matching and interval calibration are independent of agent inference. Only the dataset builder opens the official test answers.

`POST /api/v1/planning` compares four operating policies under three sensitivity cases. It reconstructs a sandbox run or computes a forecast from the selected engine history. The [planning model](planning.md) runs locally and returns all assumptions and costs without creating an investigation or scheduling maintenance.

[Industrial validation](maintenance.md) compares 2017 duration estimates with 2018 turbine stops. The browser can export the dated observations and estimates. The planner uses separate assumptions.

Tools carry bounded inputs and stable evidence identifiers. Retrieved text is serialized as untrusted data. Unknown document digests fail catalog initialization. A trusted repository maintainer owns both the corpus and its manifest. Digest validation protects against unreviewed corpus changes within that trust boundary. The critic and evidence checks complement the capability boundary.

## SDK integration

The locked SDK is openai-agents 0.26.0. The adapter uses Agent, Runner.run, function_tool, Agent.as_tool, RunConfig, hooks, RunState and OpenAIResponsesModel. Structured outputs pass through Pydantic validation and reference checks. Each investigation uses independent model context. The offline model emits function calls through the SDK, including nested manager calls. The final ticket step is deterministic in both modes because an operator reviews a fixed action list.

The budget guard reserves room for concurrent live requests, using serialized text size plus overhead and the output cap. A run uses the same limits across refinements. Transport retries are disabled in the client and SDK. The adapter retries rate-limit responses only. Provider latency, rate limits and actual charged cost remain account-specific.
