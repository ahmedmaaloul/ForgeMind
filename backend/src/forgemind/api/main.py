import asyncio
import json
from contextlib import asynccontextmanager
from typing import Literal

from fastapi import FastAPI, Header, HTTPException, Query, Request
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse, StreamingResponse

from forgemind.application.config import Settings
from forgemind.application.runtime import runtime
from forgemind.contracts.api import (
    CreateInvestigation,
    PlanningRequest,
    RigRequest,
    SandboxRequest,
    TelemetryImport,
    TwinPlan,
    WindowInvestigation,
)
from forgemind.domain.models import ApprovalDecision, IndustrialIncident, InvestigationState, Window
from forgemind.evaluation.kelmarsh import kelmarsh
from forgemind.ingest import TelemetryProblem, import_id, parse_telemetry_csv
from forgemind.observability import configure_logging
from forgemind.simulation import sandbox_id, simulate
from forgemind.simulation.hydraulics import rig, trial
from forgemind.simulation.planning import compare
from forgemind.simulation.prognostics import prognosis
from forgemind.simulation.trends import trends


def create_app(settings=None):
    cfg = settings or Settings()
    tasks = set()

    @asynccontextmanager
    async def lifespan(app):
        configure_logging()
        async with runtime(cfg) as service:
            app.state.runtime = service
            store = service.store
            for s in store.list():
                if s.status == "resuming":
                    s.status = "waiting_for_approval"
                    s.ticket_id = None
                    store.record(s, "approval_requested", "recovery", "Retry the recorded decision")
                elif s.status in ("queued", "running"):
                    s.status = "failed"
                    s.error = "Worker restarted before completion"
                    store.record(s, "investigation_failed", "recovery", s.error)
            try:
                yield
            finally:
                for task in tasks:
                    task.cancel()
                await asyncio.gather(*tasks, return_exceptions=True)

    app = FastAPI(title="ForgeMind", version="0.1.0", lifespan=lifespan)
    prefix = "/api/v1"

    @app.exception_handler(HTTPException)
    async def http_error(request, exc):
        return JSONResponse({"error": exc.detail}, status_code=exc.status_code)

    @app.exception_handler(RequestValidationError)
    async def invalid(request, exc):
        return JSONResponse(
            {"error": "Invalid request", "fields": [list(e["loc"]) for e in exc.errors()]},
            status_code=422,
        )

    def get(key):
        try:
            return app.state.runtime.store.get(key)
        except KeyError as exc:
            raise HTTPException(404, "Investigation not found") from exc

    @app.get("/health")
    def health():
        return {
            "status": "ok",
            "mock": cfg.mock_mode,
            "model": "offline" if cfg.mock_mode else cfg.openai_model,
        }

    @app.get(prefix + "/equipment")
    def equipment():
        catalog = app.state.runtime.catalog
        result = []
        for asset in catalog.equipment.values():
            case = next(
                x for x in reversed(catalog.scenarios.values()) if x["equipment_id"] == asset["id"]
            )
            stats = catalog.scope(case["id"], asset["id"]).stats
            abnormal = [k for k, v in stats.items() if v["excursions"]]
            incomplete = any(v["count"] < len(case["samples"]) for v in stats.values())
            severity = (
                "critical"
                if len(abnormal) > 1
                else "elevated"
                if abnormal or incomplete
                else "nominal"
            )
            result.append(
                {
                    **asset,
                    "scenario_id": case["id"],
                    "severity": severity,
                    "abnormal": abnormal,
                    "incomplete": incomplete,
                }
            )
        return result

    @app.get(prefix + "/equipment/{equipment_id}/sensors")
    def sensors(equipment_id: str, scenario_id: str | None = None):
        catalog = app.state.runtime.catalog
        if equipment_id not in catalog.equipment:
            raise HTTPException(404, "Unknown equipment")
        case = next(
            x for x in reversed(catalog.scenarios.values()) if x["equipment_id"] == equipment_id
        )
        if scenario_id:
            try:
                case = catalog.scope(scenario_id, equipment_id).case
            except ValueError as exc:
                raise HTTPException(422, str(exc)) from exc
        return {
            "scenario_id": case["id"],
            "equipment_id": equipment_id,
            "units": catalog.channels,
            "samples": case["samples"],
        }

    @app.get(prefix + "/scenarios")
    def scenarios():
        return [
            {k: x[k] for k in ("id", "equipment_id", "title", "summary")}
            for x in app.state.runtime.catalog.scenarios.values()
        ]

    @app.post(prefix + "/sandbox")
    def sandbox(body: SandboxRequest):
        """Simulate a window for an operator-chosen fault. Nothing is stored."""
        catalog = app.state.runtime.catalog
        if body.equipment_id not in catalog.equipment:
            raise HTTPException(404, "Unknown equipment")
        samples = simulate(
            body.equipment_id, body.fault, body.severity, body.onset_minute, body.seed
        )
        return {
            "analysis": trends(samples),
            "sandbox_id": sandbox_id(
                body.equipment_id, body.fault, body.severity, body.onset_minute, body.seed
            ),
            "equipment_id": body.equipment_id,
            "fault": body.fault,
            "severity": body.severity,
            "onset_minute": body.onset_minute,
            "seed": body.seed,
            "units": catalog.channels,
            "samples": samples,
        }

    @app.post(prefix + "/imports/telemetry")
    def import_telemetry(body: TelemetryImport):
        """Validate an operator's CSV and return it in the sample shape. Nothing is stored."""
        catalog = app.state.runtime.catalog
        if body.equipment_id not in catalog.equipment:
            raise HTTPException(404, "Unknown equipment")
        try:
            samples, ignored = parse_telemetry_csv(body.csv)
        except TelemetryProblem as exc:
            return JSONResponse(
                {"error": str(exc), "problems": [p.as_dict() for p in exc.problems]},
                status_code=422,
            )
        return {
            "analysis": trends(samples),
            "import_id": import_id(body.equipment_id, body.csv),
            "equipment_id": body.equipment_id,
            "units": catalog.channels,
            "samples": samples,
            "rows": len(samples),
            "ignored_columns": ignored,
        }

    @app.get(prefix + "/maintenance/kelmarsh")
    def maintenance_benchmark():
        """Score real turbine stops against a later calendar year."""
        return kelmarsh()

    @app.post(prefix + "/planning")
    def planning(body: PlanningRequest):
        """Compare simulated operating policies without scheduling work."""
        if (
            isinstance(body.source, TwinPlan)
            and body.source.equipment_id not in app.state.runtime.catalog.equipment
        ):
            raise HTTPException(404, "Unknown equipment")
        try:
            return compare(body)
        except KeyError as exc:
            raise HTTPException(404, "Unknown engine") from exc
        except ValueError as exc:
            raise HTTPException(422, str(exc)) from exc

    @app.get(prefix + "/prognostics/{engine}")
    def life_estimate(
        engine: int, cycle: int | None = None, mode: Literal["adaptive", "fleet"] = "adaptive"
    ):
        try:
            return prognosis(engine, cycle, mode)
        except KeyError as exc:
            raise HTTPException(404, "Unknown engine") from exc
        except ValueError as exc:
            raise HTTPException(422, str(exc)) from exc

    @app.get(prefix + "/hydraulics/{cycle}")
    def hydraulics(cycle: int, adaptive: bool = False):
        try:
            result = trial(cycle, adaptive)
        except ValueError as exc:
            raise HTTPException(404, str(exc)) from exc
        return dict(
            cycle=cycle,
            count=len(rig()[0]["cases"]),
            analysis=result,
            validation=[
                {key: fold[key] for key in ("dimension", "setting", "skipped", "scores")}
                for fold in rig()
            ],
        )

    @app.post(prefix + "/investigations/window", status_code=202, response_model=InvestigationState)
    async def investigate_window(body: WindowInvestigation):
        if not cfg.mock_mode and not body.allow_live:
            raise HTTPException(409, "Authorize the configured model to receive measurements")
        request = body.window
        if isinstance(request, RigRequest):
            analysis = hydraulics(request.cycle, request.adaptive)["analysis"]
            samples = [
                {key: row[key] for key in ("second", "pressure", "flow")}
                for row in analysis["points"]
            ]
            source, equipment, key = "rig", "RIG-001", f"RIG-{request.cycle:03d}"
            if request.adaptive:
                key += "A"
            summary = "Experimental hydraulic rig. Check measured flow against the pressure model. Service records are unavailable."
        elif isinstance(request, TelemetryImport):
            result = import_telemetry(request)
            if isinstance(result, JSONResponse):
                return result
            source, equipment, key = "import", request.equipment_id, result["import_id"]
            samples, analysis = result["samples"], result["analysis"]
            summary = "Imported telemetry. Limits are synthetic references. Service records and equipment calibration are unavailable."
        else:
            result = sandbox(request)
            source, equipment, key = "simulator", request.equipment_id, result["sandbox_id"]
            samples, analysis = result["samples"], result["analysis"]
            summary = "Blind simulation. Infer possible causes from readings alone. Service records are unavailable."
        return start(
            IndustrialIncident(scenario_id=key, equipment_id=equipment, summary=summary),
            body.mode,
            Window(source=source, samples=samples, analysis=analysis),
        )

    @app.post(prefix + "/investigations", status_code=202, response_model=InvestigationState)
    async def create(body: CreateInvestigation):
        service = app.state.runtime
        case = service.catalog.scenarios.get(body.scenario_id)
        if not case:
            raise HTTPException(404, "Scenario not found")
        if body.equipment_id and body.equipment_id != case["equipment_id"]:
            raise HTTPException(422, "Equipment does not match scenario")
        return start(
            IndustrialIncident(
                scenario_id=case["id"],
                equipment_id=case["equipment_id"],
                summary=body.summary or case["summary"],
            ),
            body.mode,
        )

    def start(incident, mode, window=None):
        service = app.state.runtime
        s = InvestigationState(
            incident=incident,
            window=window,
            mode=mode,
            mock=cfg.mock_mode,
            model="offline" if cfg.mock_mode else cfg.openai_model,
        )
        service.store.create(s)
        task = asyncio.create_task(service.engine.investigate(s))
        tasks.add(task)
        task.add_done_callback(tasks.discard)
        return s

    @app.get(
        prefix + "/investigations",
        response_model=list[InvestigationState],
        response_model_exclude={"__all__": {"window"}},
    )
    def investigations():
        return sorted(app.state.runtime.store.list(), key=lambda s: s.started_at, reverse=True)

    @app.get(prefix + "/investigations/{key}", response_model=InvestigationState)
    def investigation(key: str):
        return get(key)

    @app.get(prefix + "/investigations/{key}/events", response_class=StreamingResponse)
    async def events(
        key: str,
        request: Request,
        after: int = Query(0, ge=0),
        follow_approval: bool = False,
        last_event_id: int | None = Header(None, ge=0),
    ):
        get(key)

        async def stream():
            cursor = max(after, last_event_id or 0)
            while not await request.is_disconnected():
                store = app.state.runtime.store
                # Read status first so a terminal transition cannot race past the last event read.
                status = store.get(key).status
                batch = store.events(key, cursor)
                for event in batch:
                    cursor = event.sequence
                    yield f"id: {cursor}\ndata: {event.model_dump_json()}\n\n"
                if len(batch) == 200:
                    continue
                if status in ("completed", "failed") or (
                    status == "waiting_for_approval" and not follow_approval
                ):
                    yield "event: settled\ndata: {}\n\n"
                    return
                yield ": keepalive\n\n"
                await asyncio.sleep(0.35)

        return StreamingResponse(
            stream(),
            media_type="text/event-stream",
            headers={
                "Cache-Control": "no-cache, no-transform",
                "Content-Encoding": "identity",
                "X-Accel-Buffering": "no",
            },
        )

    @app.post(prefix + "/investigations/{key}/approval", response_model=InvestigationState)
    async def approval(key: str, body: ApprovalDecision):
        state = get(key)
        if state.decision and state.decision != body:
            raise HTTPException(409, "A different decision was already recorded")
        try:
            await app.state.runtime.engine.resume(state, body)
        except ValueError as exc:
            raise HTTPException(409, str(exc)) from exc
        return state

    @app.get(prefix + "/benchmarks")
    def benchmarks():
        result = cfg.benchmark_dir / "results.json"
        return json.loads(result.read_text()) if result.exists() else {"runs": [], "summary": []}

    return app


app = create_app()
