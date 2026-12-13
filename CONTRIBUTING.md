# Contributing to ForgeMind

Start with a machine or a measurement you want to understand. You can run ForgeMind locally without a model key.

## First contribution

1. Fork the repository, clone your fork and create a branch from `main`.
2. Run `docker compose up --build` and open [ForgeMind](http://localhost:3000). Replay the motor fault. Can you tell which reading crossed its limit and when?
3. Pick one small change. Useful examples include a clearer unit label, a test for a missing sensor reading or a correction to a dataset citation.
4. Open a pull request against `main`. Describe what you saw, what changed and how someone else can reproduce it.

For a new dataset or model, [open an issue](https://github.com/ahmedmaaloul/ForgeMind/issues/new/choose) first so we can agree on the question and a baseline. Include the source, license, units, sampling interval and how you will keep later observations out of the inputs.

## Local checks

Use Python 3.12, uv, Node 24 and Docker Compose. From the repository root, run the checks relevant to your change.

```sh
make setup
make lint
cd backend
MOCK_MODE=true uv run --locked pytest -m "not live"
cd ../frontend
npm run build
```

For browser checks, start a disposable stack from a clean checkout with no local `.env`. These tests create simulated investigations. Use separate ports and a separate Compose project so they never write to your usual database.

```sh
export WEB_PORT=3100 API_PORT=8100 COMPOSE_PROJECT_NAME=forgemindchecks
docker compose up --build --wait
cd frontend
npm ci
npx playwright install chromium
FORGE_WEB_URL=http://127.0.0.1:3100 npm run test:e2e -- --forbid-only
cd ..
docker compose down --volumes
```

If you change the simulator, run `make data` and review the generated changes. Keep evaluation answers separate from model inputs. Explain how your change affects errors or uncertainty, including cases where it performs worse.

## Review

Every pull request runs the Python tests, reproduces seeded data, checks TypeScript, builds the app and runs Chromium against Docker. The **ForgeMind CI** check reports the combined result. Failed browser runs retain diagnostic files for five days. Keep paid model calls out of tests.

Use synthetic examples or public data with permission to redistribute. Never include API keys, site names, customer work orders, raw industrial exports or private logs in public issues, pull requests or screenshots. Store local experiments under `runtime/`, which Git ignores.
