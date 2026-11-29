import time

from fastapi.testclient import TestClient

from forgemind.api.main import create_app
from forgemind.application.config import Settings


def test_api(tmp_path):
    settings = Settings(
        database_url="sqlite:///" + str(tmp_path / "test.db"),
        benchmark_dir=tmp_path,
        mock_mode=True,
    )
    with TestClient(create_app(settings)) as client:
        get = client.get
        base = "/api/v1"
        assert get("/health").json()["mock"]
        assert len(get(base + "/equipment").json()) == 5
        assert len(get(base + "/scenarios").json()) >= 20
        assert get(base + "/equipment/MTR-101/sensors").json()["samples"]
        assert get(base + "/benchmarks").json()["summary"] == []
        assert get(base + "/equipment/BAD-001/sensors").status_code == 404
        assert client.post(base + "/investigations", json={"scenario_id": "bad"}).status_code == 422
        key = client.post(base + "/investigations", json={"scenario_id": "SC-001"}).json()["id"]
        url = f"{base}/investigations/{key}"
        for _ in range(100):
            if get(url).json()["status"] == "waiting_for_approval":
                break
            time.sleep(0.03)
        stream = get(url + "/events").text
        assert "approval_requested" in stream and "event: settled" in stream
        cursor = stream.split("id: ")[-1].split("\n")[0]
        assert "tool_called" not in get(url + "/events", headers={"Last-Event-ID": cursor}).text
        assert len(get(base + "/investigations").json()) == 1
    with TestClient(create_app(settings)) as client:
        action = client.post(url + "/approval", json={"decision": "approved"})
        assert action.json()["ticket_id"]
        assert (
            client.post(
                url + "/approval", json={"decision": "rejected", "reason": "late"}
            ).status_code
            == 409
        )
