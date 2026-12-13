import pytest
from fastapi.testclient import TestClient

from forgemind.api.main import create_app
from forgemind.application.config import Settings
from forgemind.contracts.api import PlanningRequest
from forgemind.simulation.physics import simulate
from forgemind.simulation.planning import compare
from forgemind.simulation.prognostics import prognosis

TWIN = dict(
    kind="twin",
    equipment_id="MTR-101",
    fault="bearing_degradation",
    severity=0.7,
    daily_wear=5,
    energy_rate=0.18,
)
ENGINE = dict(kind="engine", engine=24, mode="adaptive", cycles_per_day=4)
BASE = dict(
    days=7,
    reduction=15,
    service_hour=96,
    planned_cost=1200,
    repair_cost=6000,
    planned_hours=4,
    repair_hours=18,
    margin_per_hour=250,
)


def run(source, **overrides):
    return compare(PlanningRequest(source=source, **(BASE | overrides)))["cases"]


def test_forecast_sensitivity_and_accounting():
    early, central, late = run(ENGINE)
    assert [c["remaining"] for c in [early, central, late]] == [12, 24, 36]
    baseline, reduced, planned, bridge = central["rows"]
    assert baseline["hour"] == 144 and baseline["event"] == "repair"
    assert baseline["total"] == 10500 and baseline["cycles"] == 25
    assert reduced["event"] == "none" and reduced["cycles"] == 23.8 and reduced["total"] == 6300
    assert planned["hour"] == 96 and planned["total"] == 2200 and planned["savings"] == 8300
    assert bridge["costs"] == dict(service=1200, outage=1000, reduced_output=3600, electricity=0)
    assert all(r["event"] == "repair" for r in early["rows"])
    assert late["rows"][2]["savings"] == -2200
    for case in (early, central, late):
        for row in case["rows"]:
            assert sum(row["costs"].values()) == pytest.approx(row["total"])
            assert row["cycles"] == pytest.approx((168 - row["lost_hours"]) / 6, abs=0.001)
            assert "kwh" not in row


def test_time_boundaries_and_partial_outage():
    assert run(ENGINE, days=6)[1]["rows"][0]["event"] == "none"
    tie = run(ENGINE, service_hour=144)[1]["rows"][2]
    assert tie["event"] == "repair" and tie["total"] == 10500
    now = run(ENGINE, service_hour=0, planned_hours=200)[1]["rows"][3]
    assert now["downtime"] == 168 and now["cycles"] == 0 and now["costs"]["reduced_output"] == 0
    late = run(ENGINE, service_hour=167)[2]["rows"][2]
    assert late["downtime"] == 1 and late["total"] == 1450
    zero = run(ENGINE, reduction=0)[1]["rows"]
    for a, b in [(0, 1), (2, 3)]:
        assert zero[a] | {"strategy": zero[b]["strategy"]} == zero[b]


def test_twin_physics_and_wear():
    cases = run(TWIN)
    assert cases == run(TWIN)
    fast, base, slow = cases
    assert (
        base["start_c"]
        == simulate("MTR-101", "bearing_degradation", 0.7, 180, 1)[-1]["temperature"]
    )
    assert fast["rows"][2]["event"] == "repair" and fast["rows"][3]["event"] == "planned"
    full, low, service, bridge = base["rows"]
    assert full["event"] == "repair" and full["hour"] == 144
    assert low["event"] == "none" and low["end_severity"] == round(70 + 35 * 0.85**2, 2)
    assert full["peak_c"] > low["peak_c"] and low["kwh"] < full["kwh"]
    assert service["end_severity"] == bridge["end_severity"] == 0
    assert service["end_c"] == 64 and bridge["kwh"] < service["kwh"]
    assert slow["rows"][0]["end_severity"] == 87.5
    for case in cases:
        for row in case["rows"]:
            assert sum(row["costs"].values()) == pytest.approx(row["total"])
            assert row["costs"]["electricity"] == round(row["kwh"] * 0.18, 2)


def test_healthy_zero_growth_and_initial_limit():
    healthy = run(TWIN | dict(fault="none"))[0]["rows"][0]
    assert (
        healthy["event"] == "none" and healthy["end_severity"] == 0 and healthy["kwh"] == 18 * 168
    )
    frozen = run(TWIN | dict(daily_wear=0))[1]["rows"][0]
    assert frozen["event"] == "none" and frozen["end_severity"] == 70
    for row in run(TWIN | dict(severity=1, daily_wear=0), service_hour=0)[1]["rows"]:
        assert row["event"] == "repair" and row["hour"] == 0 and row["kwh"] == 18 * 150


def test_planning_api(tmp_path):
    cfg = Settings(
        _env_file=None, mock_mode=True, database_url="sqlite:///" + str(tmp_path / "plan.db")
    )
    with TestClient(create_app(cfg)) as client:

        def post(source, **overrides):
            return client.post("/api/v1/planning", json=dict(source=source, **(BASE | overrides)))

        assert post(TWIN).json()["cases"] == run(TWIN)
        earlier = post(ENGINE | dict(cycle=30, mode="fleet")).json()
        assert earlier["cases"][1]["remaining"] == prognosis(24, 30, "fleet")["remaining"]
        assert post(ENGINE).json()["inputs"]["source"]["cycle"] == 186
        assert post(TWIN | dict(equipment_id="ZZZ-999")).status_code == 404
        assert post(ENGINE | dict(engine=101)).status_code == 404
        for changes in [
            dict(service_hour=168),
            dict(reduction=51),
            dict(days=31),
            dict(planned_cost=-1),
            dict(days=0),
        ]:
            assert post(TWIN, **changes).status_code == 422
        for source in [
            ENGINE | dict(cycle=187),
            ENGINE | dict(cycles_per_day=0),
            ENGINE | dict(remaining=7),
            TWIN | dict(fault="signal_dropout"),
            TWIN | dict(fault="transducer_drift"),
            TWIN | dict(daily_wear="NaN"),
            TWIN | dict(energy_rate=-1),
        ]:
            assert post(source).status_code == 422


def test_quote_limit_matches_the_best_alternative():
    early, central, late = run(ENGINE)
    assert all(r["break_even_eur"] is None for r in early["rows"])
    assert central["rows"][2]["break_even_eur"] == 5300
    assert central["rows"][3]["break_even_eur"] == 1700
    assert late["rows"][2]["break_even_eur"] == -1000
    at_limit = run(ENGINE, planned_cost=5300)[1]["rows"]
    assert at_limit[1]["total"] == at_limit[2]["total"] == 6300
    assert at_limit[2]["break_even_eur"] == 5300
