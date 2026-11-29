import argparse
import asyncio
import csv
import json
import os
import tempfile
from pathlib import Path

from forgemind.application.config import ROOT, Settings
from forgemind.domain.models import IndustrialIncident, InvestigationState, now
from forgemind.engines.openai.engine import SDKEngine
from forgemind.evaluation.metrics import aggregate, score
from forgemind.infrastructure.store import Store
from forgemind.tools.catalog import Catalog

MODES = ["single_agent", "parallel_workflow", "manager_tools"]


def export(path: Path, rows, meta):
    path.mkdir(parents=True, exist_ok=True)
    for ext in ("csv", "json"):
        with tempfile.NamedTemporaryFile("w", dir=path, delete=False, newline="") as f:
            if ext == "json":
                json.dump(dict(metadata=meta, summary=aggregate(rows), runs=rows), f, indent=2)
            else:
                writer = csv.DictWriter(f, fieldnames=rows[0].keys())
                writer.writeheader()
                writer.writerows(rows)
        os.replace(f.name, path / f"results.{ext}")


async def benchmark(args):
    cfg = Settings()
    if args.live and cfg.mock_mode:
        raise ValueError("Set MOCK_MODE=false for a live benchmark")
    cfg.mock_mode = not args.live
    cfg.openai_model = args.model or cfg.openai_model
    cfg.openai_critic_model = cfg.openai_model
    catalog = Catalog()
    labels = json.loads((ROOT / "benchmarks/ground-truth.json").read_text())
    modes = MODES if args.mode == "all" else [args.mode]
    if not 1 <= args.scenarios <= len(labels) or args.repetitions < 1 or args.max_budget <= 0:
        raise ValueError("Choose a valid scenario count, repetition count and positive budget")
    store = Store("sqlite:///:memory:")
    engine = SDKEngine(cfg, store, catalog)
    rows = []
    ceiling = cfg.max_run_budget_usd
    try:
        await engine.setup()
        remaining = args.max_budget
        for rep in range(args.repetitions):
            for case in list(catalog.scenarios.values())[: args.scenarios]:
                for mode in modes:
                    cfg.max_run_budget_usd = min(ceiling, remaining)
                    if remaining <= 0:
                        return
                    state = InvestigationState(
                        incident=IndustrialIncident(
                            scenario_id=case["id"],
                            equipment_id=case["equipment_id"],
                            summary=case["summary"],
                        ),
                        mock=cfg.mock_mode,
                        model="offline" if cfg.mock_mode else cfg.openai_model,
                        mode=mode,
                    )
                    store.create(state)
                    await engine.investigate(state)
                    rows.append({**score(state, labels[case["id"]]), "repetition": rep + 1})
                    if args.live:
                        remaining -= state.metrics.estimated_cost_usd or 0
                        if state.status == "failed":
                            return  # An ambiguous provider failure may have incurred charges.
    finally:
        if rows:
            export(
                args.output or cfg.benchmark_dir,
                rows,
                dict(
                    recorded_at=now().isoformat(),
                    seed=73021,
                    repetitions=args.repetitions,
                    scenarios=args.scenarios,
                    max_budget_usd=args.max_budget,
                ),
            )
            print(f"Recorded {len(rows)} investigations in {args.output or cfg.benchmark_dir}")
        if engine.client:
            await engine.client.close()
        store.engine.dispose()


def main():
    parser = argparse.ArgumentParser(description="Evaluate ForgeMind on isolated seeded cases")
    parser.add_argument("--mode", choices=["all", *MODES], default="all")
    parser.add_argument("--scenarios", type=int, default=25)
    parser.add_argument("--repetitions", type=int, default=1)
    parser.add_argument("--model")
    parser.add_argument("--max-budget", type=float, default=1)
    parser.add_argument("--output", type=Path)
    parser.add_argument(
        "--live", action="store_true", help="Explicitly authorize billed model calls"
    )
    asyncio.run(benchmark(parser.parse_args()))


if __name__ == "__main__":
    main()
