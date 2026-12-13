import pytest
from fastapi.testclient import TestClient

from forgemind.api.main import create_app
from forgemind.application.config import Settings
from forgemind.evaluation.prognostics import index_model, transform
from forgemind.simulation.hydraulics import adapt, rig, trial
from forgemind.simulation.prognostics import calibrated, fleet, prognosis


def test_adaptation_rejects_sparse_or_distant_references():
    fixed = {"intercept": 8, "lower_limit": -0.1}
    with pytest.raises(ValueError):
        adapt(fixed, 30, [(30, 0)] * 19 + [(33, 0)] * 100)
    adjusted = adapt(fixed, 30, [(30, 0.2)] * 60 + [(31, 2)] * 90)
    assert adjusted["adjustment"] == 0.2 and adjusted["intercept"] == 8.2
    assert adjusted["lower_limit"] == -0.1
    assert fixed == {"intercept": 8, "lower_limit": -0.1}


def test_pump_comparison_uses_same_eligible_cycles():
    for fold in rig()[3:]:
        base = fold["scores"]["residual"]
        local = fold["scores"]["adaptive"]
        assert local["unavailable"] == 0
        assert local["tp"] + local["fn"] == base["tp"] + base["fn"]
        assert local["tn"] + local["fp"] == base["tn"] + base["fp"]
    assert sum(f["scores"]["adaptive"]["fp"] for f in rig()[3:]) == 0
    assert sum(f["scores"]["adaptive"]["fn"] for f in rig()[3:]) == 1
    for i in range(1, 490):
        original, adjusted = trial(i), trial(i, True)
        assert [p["flow"] for p in original["points"]] == [p["flow"] for p in adjusted["points"]]
        assert 20 <= adjusted["model"]["local_count"] <= 60
        assert "reference" not in adjusted["model"]


def test_sensor_index_accounts_for_opposite_directions():
    unit = [[5, 3]] * 15 + [[10, 1]] * 10
    model = index_model([unit])
    assert transform(model, [[5, 3], [7.5, 2], [10, 1]]) == [0, 50, 100]
    assert calibrated([10] * 15 + [50] * 10, "adaptive")[-1] == 44


def test_no_future_samples_affect_predictions(monkeypatch):
    from forgemind.simulation import prognostics

    data = fleet()
    original = prognosis(24, 60)
    modified = data["engines"][23][:60] + [1e8] * 126
    engines = data["engines"].copy()
    engines[23] = modified
    monkeypatch.setattr(prognostics, "fleet", lambda: dict(data, engines=engines))
    assert prognosis(24, 60) == original
    assert prognosis(24)["correction"] == original["correction"]
    assert original["observed"] == prognosis(24)["observed"][:46]


@pytest.mark.parametrize("mode", ["adaptive", "fleet"])
def test_forecast_contract(mode):
    for engine in range(1, 101):
        r = prognosis(engine, mode=mode)
        assert r["cycle"] == r["available"] == len(r["observed"]) + r["first"] - 1
        assert len(r["forecast"]) == r["remaining"] > 0
        assert 0 <= r["lower"] <= r["remaining"] <= r["upper"]
        assert not {"target", "targets", "reference", "models"} & r.keys()
    metrics = r["validation"]
    assert metrics["adaptive"]["mae"] < metrics["fleet"]["mae"] < metrics["age_mae"]
    assert metrics[mode]["forecast_mae"] < metrics[mode]["persistence_mae"]
    assert metrics[mode]["forecast_count"] == 96
    assert 0 < metrics[mode]["covered"] <= metrics["count"] == 100


def test_prognostics_api(tmp_path):
    cfg = Settings(
        _env_file=None, mock_mode=True, database_url="sqlite:///" + str(tmp_path / "life.db")
    )
    with TestClient(create_app(cfg)) as client:
        url = "/api/v1/prognostics/"
        for engine in [0, 101]:
            assert client.get(url + str(engine)).status_code == 404
        for query in ["cycle=29", "cycle=32", "mode=unknown"]:
            assert client.get(url + "1?" + query).status_code == 422
        assert client.get(url + "1?cycle=30&mode=fleet").json() == prognosis(1, 30, "fleet")
        assert client.get(url + "24").json() == prognosis(24)
        assert client.get("/api/v1/hydraulics/1?adaptive=true").json()["analysis"] == trial(1, True)
