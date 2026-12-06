import ast
from pathlib import Path

import pytest
from fastapi.testclient import TestClient

from forgemind.api.main import create_app
from forgemind.application.config import Settings
from forgemind.simulation import FAULTS, SAMPLES, sandbox_id, simulate
from forgemind.tools.catalog import Catalog

CHANNELS = ("vibration", "temperature", "pressure", "power", "speed")
LIMITS = {k: v["thresholds"] for k, v in Catalog().equipment.items()}
ONSET = 180

# Channels each fault must push over its limit at full severity, on every asset.
SIGNATURES = {
    "bearing_degradation": {"vibration"},
    "lubrication_failure": {"temperature", "vibration"},
    "cooling_degradation": {"temperature"},
    "misalignment": {"vibration", "power"},
    "transducer_drift": {"pressure"},
}


def over(rows, limits):
    return {
        c: [r["minute"] for r in rows if r[c] is not None and r[c] > limits[c]] for c in CHANNELS
    }


def test_windows_are_deterministic_and_seeded():
    first = simulate("MTR-101", "misalignment", 0.7, 120, 3)
    assert first == simulate("MTR-101", "misalignment", 0.7, 120, 3)
    assert first != simulate("MTR-101", "misalignment", 0.7, 120, 4)
    assert len(first) == SAMPLES
    assert [r["minute"] for r in first] == list(range(0, 480, 10))


@pytest.mark.parametrize("asset", sorted(LIMITS))
def test_healthy_machines_stay_within_limits(asset):
    for seed in range(50):
        crossings = over(simulate(asset, "none", 0.0, ONSET, seed), LIMITS[asset])
        assert not any(crossings.values()), (seed, crossings)


@pytest.mark.parametrize("fault", sorted(SIGNATURES))
@pytest.mark.parametrize("asset", sorted(LIMITS))
def test_each_fault_has_its_signature_after_onset(fault, asset):
    crossings = over(simulate(asset, fault, 1.0, ONSET, 7), LIMITS[asset])
    crossed = {c for c, minutes in crossings.items() if minutes}
    assert crossed == SIGNATURES[fault]
    assert all(m > ONSET for minutes in crossings.values() for m in minutes)


def test_mild_faults_develop_more_slowly_than_severe_ones():
    mild = over(simulate("MTR-101", "cooling_degradation", 0.4, ONSET, 7), LIMITS["MTR-101"])
    severe = over(simulate("MTR-101", "cooling_degradation", 1.0, ONSET, 7), LIMITS["MTR-101"])
    assert len(mild["temperature"]) < len(severe["temperature"])


def test_dropout_removes_readings_only_after_onset():
    rows = simulate("BRG-404", "signal_dropout", 1.0, ONSET, 2)
    before = [r for r in rows if r["minute"] <= ONSET]
    after = [r for r in rows if r["minute"] > ONSET]
    assert all(r[c] is not None for r in before for c in CHANNELS)
    assert all(r[c] is None for r in after for c in ("vibration", "temperature", "speed"))
    assert all(r["pressure"] is not None and r["power"] is not None for r in after)


def test_invalid_inputs_are_refused():
    with pytest.raises(ValueError):
        simulate("MTR-101", "meltdown", 0.5)  # type: ignore[arg-type]
    with pytest.raises(ValueError):
        simulate("MTR-101", "misalignment", 1.5)
    with pytest.raises(ValueError):
        simulate("MTR-101", "misalignment", 0.5, onset_minute=470)


def test_sandbox_ids_never_look_like_scenarios():
    key = sandbox_id("MTR-101", "misalignment", 0.7, 120, 3)
    assert key.startswith("SBX-") and key == sandbox_id("MTR-101", "misalignment", 0.7, 120, 3)
    assert key != sandbox_id("MTR-101", "misalignment", 0.7, 120, 4)


def test_simulation_does_not_import_the_agent_sdk():
    source = Path(__file__).parents[1] / "src/forgemind/simulation"
    for path in source.glob("*.py"):
        for node in ast.walk(ast.parse(path.read_text())):
            if isinstance(node, ast.Import):
                modules = [alias.name for alias in node.names]
            elif isinstance(node, ast.ImportFrom):
                modules = [node.module or ""]
            else:
                continue
            assert not any(m.split(".")[0] in ("agents", "openai") for m in modules), path


def test_sandbox_api(tmp_path):
    settings = Settings(
        _env_file=None,
        database_url="sqlite:///" + str(tmp_path / "test.db"),
        benchmark_dir=tmp_path,
        mock_mode=True,
    )
    with TestClient(create_app(settings)) as client:
        url = "/api/v1/sandbox"
        body = {
            "equipment_id": "CMP-303",
            "fault": "transducer_drift",
            "severity": 1,
            "onset_minute": 180,
            "seed": 5,
        }
        first = client.post(url, json=body)
        assert first.status_code == 200
        data = first.json()
        assert data["sandbox_id"].startswith("SBX-")
        assert len(data["samples"]) == SAMPLES and data["units"]["pressure"] == "bar"
        assert data == client.post(url, json=body).json()
        assert client.post(url, json={**body, "equipment_id": "BAD-001"}).status_code == 404
        for bad in (
            {"severity": 1.5},
            {"onset_minute": 470},
            {"fault": "meltdown"},
            {"seed": -1},
            {"extra": True},
        ):
            assert client.post(url, json={**body, **bad}).status_code == 422, bad
        # The sandbox never adds to the investigation store or the scenario list.
        assert client.get("/api/v1/investigations").json() == []
        assert all(s["id"].startswith("SC-") for s in client.get("/api/v1/scenarios").json())
    assert set(FAULTS) >= set(SIGNATURES) | {"none", "signal_dropout"}
