import json
import time

import pytest
from fastapi.testclient import TestClient

from forgemind.api.main import create_app
from forgemind.application.config import Settings
from forgemind.evaluation.hydraulics import evaluate, fit
from forgemind.simulation.hydraulics import rig, trial
from forgemind.simulation.physics import simulate
from forgemind.simulation.trends import trends


def settings(tmp_path):
    return Settings(
        _env_file=None, database_url="sqlite:///" + str(tmp_path / "windows.db"), mock_mode=True
    )


def run(client, window, mode="parallel_workflow"):
    result = client.post("/api/v1/investigations/window", json=dict(window=window, mode=mode))
    assert result.status_code == 202, result.text
    url = "/api/v1/investigations/" + result.json()["id"]
    for _ in range(150):
        state = client.get(url).json()
        if state["status"] not in ("running", "queued"):
            break
        time.sleep(0.03)
    assert state["report"], state["error"]
    return url, state


def test_reference_model():
    def case(loss):
        return [dict(pressure=p, flow=10 - p * 0.01 - loss) for p in (120, 140, 160)]

    model = fit([case(0), case(0)])
    assert model["loss_per_bar"] == 0.01
    result = evaluate(model, [(case(0), 0), (case(0.5), 1)])
    assert result["scores"]["residual"] == dict(tp=1, fp=0, tn=1, fn=0)
    assert rig()[2]["scores"]["residual"]["fp"] == 146
    for folds in [rig()[:3], rig()[3:]]:
        assert sum(sum(f["scores"]["residual"].values()) + f["skipped"] for f in folds) == 1449
        assert sum(f["skipped"] for f in folds) == 233
    assert sum(f["scores"]["residual"]["fp"] for f in rig()[3:]) == 12
    assert sum(f["scores"]["flow"]["fp"] for f in rig()[3:]) == 13
    assert len(rig()[0]["cases"]) == 489
    assert trial(1)["low_flow"]
    assert sum(trial(i)["low_flow"] for i in range(1, 490)) == 320


@pytest.mark.parametrize("mode", ["parallel_workflow", "manager_tools", "single_agent"])
def test_rig(tmp_path, mode):
    with TestClient(create_app(settings(tmp_path))) as client:
        for i in (0, 490):
            assert client.get(f"/api/v1/hydraulics/{i}").status_code == 404
        case = client.get("/api/v1/hydraulics/1").json()
        url, s = run(client, {"cycle": 1}, mode)
        assert s["report"]["ranked_hypotheses"][0]["cause"] == "pump_leakage"
        assert s["window"]["analysis"] == case["analysis"]
        assert (
            s["evidence"]["RIG-001/detect_anomalies"]["values"]["points"]
            == case["analysis"]["points"]
        )
        assert "scores" not in json.dumps(s)
        assert "window" not in client.get("/api/v1/investigations").json()[0]
        assert s["status"] == "waiting_for_approval"
    with TestClient(create_app(settings(tmp_path))) as client:
        approved = client.post(url + "/approval", json={"decision": "approved"}).json()
        assert approved["ticket_id"]


def test_blind(tmp_path):
    with TestClient(create_app(settings(tmp_path))) as client:
        for fault in ("lubrication_failure", "cooling_degradation", "none", "signal_dropout"):
            window = dict(equipment_id="MTR-101", fault=fault, severity=0.7, seed=1)
            preview = client.post("/api/v1/sandbox", json=window).json()
            _, s = run(client, window)
            assert s["window"]["samples"] == preview["samples"]
            assert s["incident"]["scenario_id"] == preview["sandbox_id"]
            assert fault not in json.dumps(s["incident"])
            assert '"fault"' not in json.dumps(s["window"])
            assert s["report"]["ranked_hypotheses"][0]["cause"] == {
                "none": "normal",
                "signal_dropout": "insufficient_evidence",
            }.get(fault, fault)
        assert len(client.get("/api/v1/scenarios").json()) == 25


def test_csv(tmp_path):
    cfg = settings(tmp_path)
    with TestClient(create_app(cfg)) as client:
        body = {
            "equipment_id": "PMP-202",
            "csv": "minute,vibration,temperature,pressure,power,speed,note\n0,2,64,6,18,1480,secret\n10,,80,6,18,1480,secret",
        }
        preview = client.post("/api/v1/imports/telemetry", json=body).json()
        url, s = run(client, body)
        assert "secret" not in json.dumps(s)
        assert (
            s["evidence"][preview["import_id"] + "/get_sensor_history"]["values"]["samples"]
            == preview["samples"]
        )
        assert s["incident"]["scenario_id"] == preview["import_id"]
        assert s["report"]["critic_verdict"]["verdict"] == "insufficient_evidence"
        assert s["window"]["samples"] == preview["samples"]
        assert (
            client.post(
                "/api/v1/investigations/window", json={"window": {**body, "csv": "bad"}}
            ).status_code
            == 422
        )
        cfg.mock_mode = False
        assert (
            client.post("/api/v1/investigations/window", json={"window": body}).status_code == 409
        )
        cfg.mock_mode = True
        assert len(client.get("/api/v1/investigations").json()) == 1


def test_change_before_limit():
    for seed in range(100):
        for fault, direction in (
            ("lubrication_failure", "rising"),
            ("cooling_degradation", "steady"),
        ):
            rows = simulate("MTR-101", fault, 0.7, 180, seed)
            assert trends(rows)["trends"]["vibration"]["direction"] == direction
