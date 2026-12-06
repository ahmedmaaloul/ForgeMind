import ast
from pathlib import Path

import pytest
from fastapi.testclient import TestClient

from forgemind.api.main import create_app
from forgemind.application.config import Settings
from forgemind.ingest import MAX_BYTES, MAX_ROWS, TelemetryProblem, import_id, parse_telemetry_csv

HEADER = "minute,vibration,temperature,pressure,power,speed"


def problems(text):
    with pytest.raises(TelemetryProblem) as caught:
        parse_telemetry_csv(text)
    return [(p.row, p.column) for p in caught.value.problems]


def test_parses_european_files_and_reports_ignored_columns():
    text = "﻿Minute;Vibration;Temperature;Pressure;Power;Speed;Site\n0;2,2;64;6;18;1480;A\n10;;65,5;6;18;1481;A\n"
    samples, ignored = parse_telemetry_csv(text)
    assert ignored == ["site"]
    assert samples[0] == {
        "minute": 0,
        "vibration": 2.2,
        "temperature": 64,
        "pressure": 6,
        "power": 18,
        "speed": 1480,
    }
    assert samples[1]["vibration"] is None and samples[1]["temperature"] == 65.5


def test_collects_every_problem_with_its_row_and_column():
    text = f"{HEADER}\n0,x,64,6,18,1480\n0,2,64,-1,18,1480\n10,2,inf,6,18,1480\n"
    assert problems(text) == [
        (2, "vibration"),
        (3, "minute"),
        (3, "pressure"),
        (4, "temperature"),
    ]


@pytest.mark.parametrize(
    "text, expected",
    [
        ("", [(None, None)]),
        (
            "minute,vibration\n0,2\n10,2\n",
            [(1, c) for c in ("temperature", "pressure", "power", "speed")],
        ),
        (f"{HEADER},speed\n0,2,64,6,18,1480,1\n", [(1, "speed")]),
        (f"{HEADER}\n0,2,64,6,18,1480\n", [(None, None)]),
        (f"{HEADER}\nsoon,2,64,6,18,1480\n10,2,64,6,18,1480\n", [(2, "minute")]),
    ],
)
def test_refuses_unusable_files(text, expected):
    assert problems(text) == expected


def test_enforces_size_and_row_limits():
    assert problems("a" * (MAX_BYTES + 1)) == [(None, None)]
    rows = "\n".join(f"{m},2,64,6,18,1480" for m in range(MAX_ROWS + 1))
    assert problems(f"{HEADER}\n{rows}\n")[-1] == (MAX_ROWS + 2, None)


def test_import_ids_are_stable_and_distinct():
    key = import_id("MTR-101", "x")
    assert key.startswith("CSV-") and key == import_id("MTR-101", "x")
    assert key != import_id("PMP-202", "x")


def test_ingest_does_not_import_the_agent_sdk():
    for path in (Path(__file__).parents[1] / "src/forgemind/ingest").glob("*.py"):
        for node in ast.walk(ast.parse(path.read_text())):
            if isinstance(node, ast.Import):
                modules = [alias.name for alias in node.names]
            elif isinstance(node, ast.ImportFrom):
                modules = [node.module or ""]
            else:
                continue
            assert not any(m.split(".")[0] in ("agents", "openai") for m in modules), path


def test_import_api(tmp_path):
    settings = Settings(
        _env_file=None,
        database_url="sqlite:///" + str(tmp_path / "test.db"),
        benchmark_dir=tmp_path,
        mock_mode=True,
    )
    url = "/api/v1/imports/telemetry"
    good = f"{HEADER}\n0,2,64,6,18,1480\n10,2.1,82,6,18,1481\n"
    with TestClient(create_app(settings)) as client:
        ok = client.post(url, json={"equipment_id": "MTR-101", "csv": good})
        assert ok.status_code == 200
        data = ok.json()
        assert data["import_id"].startswith("CSV-") and data["rows"] == 2
        assert data["units"]["temperature"] == "°C" and data["ignored_columns"] == []
        bad = client.post(
            url, json={"equipment_id": "MTR-101", "csv": f"{HEADER}\n0,x,64,6,18,1\n"}
        )
        assert bad.status_code == 422
        assert bad.json()["problems"][0] == {
            "row": 2,
            "column": "vibration",
            "message": "'x' is not a number",
        }
        assert client.post(url, json={"equipment_id": "BAD-001", "csv": good}).status_code == 404
        assert client.post(url, json={"equipment_id": "MTR-101", "csv": ""}).status_code == 422
        assert (
            client.post(url, json={"equipment_id": "MTR-101", "csv": good, "x": 1}).status_code
            == 422
        )
        # Imports never become investigations.
        assert client.get("/api/v1/investigations").json() == []
