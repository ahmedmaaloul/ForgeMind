import json
from functools import cached_property
from hashlib import sha256
from pathlib import Path
from statistics import correlation, mean, pstdev

from forgemind.application.config import ROOT
from forgemind.domain.models import Evidence, Window

MAX_QUERY_LENGTH = 160

TOOLS = {
    "sensor": (
        "get_sensor_history",
        "calculate_sensor_statistics",
        "detect_anomalies",
        "compare_operating_thresholds",
    ),
    "knowledge": (
        "search_technical_documents",
        "get_equipment_specifications",
        "get_known_failure_modes",
    ),
    "maintenance": (
        "get_maintenance_history",
        "get_previous_incidents",
        "check_maintenance_schedule",
        "get_component_lifecycle",
    ),
}


class Catalog:
    def __init__(self, path: Path = ROOT / "datasets/corpus.json"):
        data = json.loads(path.read_text())
        self.equipment = {x["id"]: x for x in data["equipment"]}
        self.scenarios = {x["id"]: x for x in data["scenarios"]}
        self.channels = data["channels"]
        digests = json.loads((path.parent / "document-digests.json").read_text())
        self.documents = [
            d
            for d in data["documents"]
            if digests.get(d["id"]) == sha256(json.dumps(d, sort_keys=True).encode()).hexdigest()
        ]
        if len(self.documents) != len(data["documents"]):
            raise ValueError("Technical document failed corpus integrity check")

    def scope(
        self, scenario_id: str, equipment_id: str, window: Window | None = None
    ) -> "CaseTools | RigTools":
        if window:
            if window.source == "rig":
                return RigTools(scenario_id, window)
            return CaseTools(
                self,
                dict(
                    id=scenario_id,
                    equipment_id=equipment_id,
                    samples=window.samples,
                    analysis=window.analysis,
                ),
            )
        case = self.scenarios.get(scenario_id)
        if case is None or case["equipment_id"] != equipment_id:
            raise ValueError("Unknown scenario or mismatched equipment")
        return CaseTools(self, case)


class CaseTools:
    def __init__(self, catalog, case):
        self.catalog = catalog
        self.case = case
        self.asset = catalog.equipment[case["equipment_id"]]

    @cached_property
    def stats(self):
        result = {}
        for channel, limit in self.asset["thresholds"].items():
            values = [row[channel] for row in self.case["samples"] if row[channel] is not None]
            baseline = [
                row[channel] for row in self.case["samples"][:16] if row[channel] is not None
            ]
            spread = pstdev(baseline) if baseline else 0
            result[channel] = dict(
                count=len(values),
                mean=round(mean(values), 3) if values else None,
                peak=max(values, default=None),
                baseline_sd=round(spread, 3),
                peak_z=round((max(values) - mean(baseline)) / spread, 2) if spread else None,
                excursions=sum(v > limit for v in values),
                limit=limit,
            )
        return result

    def read(self, role: str, name: str, query: str = "") -> Evidence:
        if name not in TOOLS.get(role, ()) or len(query) > MAX_QUERY_LENGTH:
            raise ValueError("Invalid tool or query")
        if role == "maintenance" and "maintenance" not in self.case:
            return unavailable(self.case["id"], name)
        m = self.case.get("maintenance")
        abnormal = [k for k, v in self.stats.items() if v["excursions"]]
        match name:
            case "get_sensor_history":
                samples = self.case["samples"]
                if "analysis" in self.case:
                    # Bound model input while retaining both ends of a custom window.
                    n = min(len(samples), 24)
                    history = [samples[round(i * (len(samples) - 1) / (n - 1))] for i in range(n)]
                else:
                    history = samples[::4]
                payload = {
                    "samples": history,
                    "units": self.catalog.channels,
                }
            case "calculate_sensor_statistics":
                payload = self.stats
            case "detect_anomalies":
                pairs = {}
                for i, a in enumerate(abnormal):
                    for b in abnormal[i + 1 :]:
                        rows = [
                            (x[a], x[b])
                            for x in self.case["samples"]
                            if x[a] is not None and x[b] is not None
                        ]
                        if len(rows) > 1 and all(len(set(v)) > 1 for v in zip(*rows, strict=True)):
                            pairs[f"{a}/{b}"] = round(correlation(*zip(*rows, strict=True)), 3)
                payload = {
                    "channels": abnormal,
                    "missing": [
                        k for k, v in self.stats.items() if v["count"] < len(self.case["samples"])
                    ],
                    "correlations": pairs,
                }
                if "analysis" in self.case:
                    payload.update(self.case["analysis"], units=self.catalog.channels)
            case "compare_operating_thresholds":
                payload = {
                    k: {"peak": v["peak"], "limit": v["limit"]} for k, v in self.stats.items()
                }
            case "search_technical_documents" | "get_known_failure_modes":
                words = set(query.lower().split())
                docs = sorted(
                    self.catalog.documents,
                    key=lambda d: (
                        -len(words.intersection((d["text"] + " " + d["title"]).lower().split()))
                    ),
                )
                payload = {"documents": docs[:3] if query else docs}
            case "get_equipment_specifications":
                payload = self.asset
            case "get_previous_incidents":
                payload = {"records": m["previous_incidents"]}
            case "check_maintenance_schedule":
                payload = {
                    "overdue": m["last_service_days"] > m["interval_days"],
                    "interval_days": m["interval_days"],
                    "elapsed_days": m["last_service_days"],
                }
            case "get_component_lifecycle":
                payload = {k: m[k] for k in ("component_age_hours", "rated_life_hours")}
            case "get_maintenance_history":
                payload = {
                    k: m[k]
                    for k in (
                        "work",
                        "work_orders",
                        "last_service_days",
                        "reference_gauge",
                        "calibration_check",
                    )
                }
        suffix = "-" + sha256(query.encode()).hexdigest()[:10] if query else ""
        return Evidence(
            id=f"{self.case['id']}/{name}{suffix}",
            source=role,
            tool=name,
            summary=name.replace("_", " ").capitalize(),
            values=payload,
        )


def unavailable(key, name):
    return Evidence(
        id=f"{key}/{name}",
        source="maintenance",
        tool=name,
        summary="No service records supplied",
        values={"available": False},
    )


class RigTools:
    """The rig has its own instruments and no connection to simulated asset records."""

    def __init__(self, key, window):
        self.key, self.window = key, window

    def read(self, role, name, query=""):
        if name not in TOOLS.get(role, ()) or len(query) > MAX_QUERY_LENGTH:
            raise ValueError("Invalid tool or query")
        if role == "maintenance":
            return unavailable(self.key, name)
        analysis = self.window.analysis
        units = {"flow": "L/min", "pressure": "bar", "second": "s"}
        if role == "knowledge":
            payload = dict(
                units=units,
                source="ZeMA hydraulic rig via UCI",
                interpretation="An unusual flow deficit could reflect internal pump leakage, valve behaviour or operating conditions. Cooler changes can invalidate this reference. No service records or manufacturer limits.",
            )
        elif name == "get_sensor_history":
            payload = dict(samples=self.window.samples, units=units, averaging_seconds=6)
        elif name == "detect_anomalies":
            payload = dict(
                channels=["flow"] if analysis["low_flow"] else [],
                missing=[],
                units=units,
                **analysis,
            )
        elif name == "compare_operating_thresholds":
            payload = dict(
                mean_residual=analysis["mean_residual"],
                lower_limit=analysis["model"]["lower_limit"],
                unit="L/min",
            )
        else:
            payload = dict(
                mean_flow=analysis["mean_flow"],
                mean_expected=analysis["mean_expected"],
                unit="L/min",
            )
        return Evidence(
            id=f"{self.key}/{name}",
            source=role,
            tool=name,
            summary=name.replace("_", " ").capitalize(),
            values=payload,
        )
