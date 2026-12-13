from forgemind.evaluation.kelmarsh import duration_metrics, kelmarsh


def test_published_stop_log_and_errors():
    result = kelmarsh()
    assert result["digest"] == "562ab17fcd9f88dc8f534b5953da8f17e601bd6607a28c75ee06d46bf82170cf"
    aggregate, *assets = result["scopes"]
    assert len(assets) == 6
    assert aggregate["training"] == sum(s["training"] for s in assets) == 269
    assert aggregate["tested"] == sum(s["tested"] for s in assets) == 224
    assert all(
        r["partition"] == ("training" if r["stopped_at"].year == 2017 else "test")
        for r in result["evidence"]
    )
    metrics = aggregate["metrics"]
    assert metrics["planned"]["models"]["median"]["mae"] == 1.3119
    assert metrics["planned"]["models"]["last"]["mae"] == 1.2849
    assert metrics["forced_outage"]["models"]["average"]["projected_total"] == 145.872
    assert metrics["forced_outage"]["total"] == 88.2875


def test_later_stops_only_affect_the_error():
    stops = [r for r in kelmarsh()["evidence"] if r["kind"] == "forced_outage"]
    earlier = duration_metrics(stops)["models"]
    for row in stops:
        if row["partition"] == "test":
            row["hours"] = 100
    later = duration_metrics(stops)["models"]
    for method, model in earlier.items():
        assert later[method]["estimate"] == model["estimate"]
        assert later[method]["mae"] != model["mae"]
