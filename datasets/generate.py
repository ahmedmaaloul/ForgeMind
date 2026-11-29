"""Regenerate the public telemetry corpus and separately held evaluation answers."""
import json
import random
from pathlib import Path

HERE = Path(__file__).resolve().parent
CHANNELS = {"temperature": ("°C", 64, 80), "vibration": ("mm/s", 2.2, 4.5), "pressure": ("bar", 6, 8), "power": ("kW", 18, 24), "speed": ("rpm", 1480, 1580)}
ASSETS = [("MTR-101", "Electric motor", "Drive hall"), ("PMP-202", "Hydraulic pump", "Fluid systems"), ("CMP-303", "Compressor", "Air handling"), ("BRG-404", "Industrial bearing", "Assembly line"), ("CLG-505", "Cooling system", "Thermal plant")]
PATTERNS = [
    ("Bearing inspection", ["vibration"], ["bearing_degradation"]),
    ("Thermal excursion", ["temperature"], ["cooling_degradation"]),
    ("Load imbalance", ["vibration", "power"], ["misalignment"]),
    ("Friction trend", ["vibration", "temperature"], ["lubrication_failure"]),
    ("Steady load", [], ["normal"]),
    ("Transducer drift", ["pressure"], ["sensor_malfunction"]),
    ("Partial acquisition", [], ["insufficient_evidence"]),
    ("Conflicting readings", ["pressure"], ["insufficient_evidence"]),
    ("Coupled excursion", ["vibration", "temperature", "power"], ["misalignment", "cooling_degradation"]),
    ("Acquisition gap", [], ["insufficient_evidence"]),
]
DOCS = [
    ("D01", "Bearing wear", "A sustained rise in vibration can indicate bearing race wear. Inspect the race and verify shaft alignment."),
    ("D02", "Cooling circuit", "Elevated temperature with steady speed can indicate reduced heat transfer. Inspect coolant circulation."),
    ("D03", "Shaft alignment", "Coupled vibration and power increases warrant a shaft alignment inspection."),
    ("D04", "Lubrication interval", "Rising temperature and vibration with overdue lubrication support a friction-related failure."),
    ("D05", "Transducer verification", "Disagreement between the pressure channel and a reference gauge requires independent verification."),
]


def generate(seed=73021):
    rng = random.Random(seed)
    equipment = [dict(id=i, name=n, area=a, thresholds={k: round(v[2]*(1+j*.03),2) for k,v in CHANNELS.items()}) for j,(i,n,a) in enumerate(ASSETS)]
    cases, truth = [], {}
    for index in range(25):
        pattern = index % 10
        title, active, causes = PATTERNS[pattern]
        asset = equipment[(index + index // 10) % 5]
        case_id = f"SC-{index+1:03d}"
        samples = []
        for minute in range(48):
            row = {"minute": minute*10}
            for channel, (_, base, _) in CHANNELS.items():
                threshold = asset["thresholds"][channel]
                value = base * (1+rng.uniform(-.035,.035))
                if channel in active:
                    value += max(0, (minute-18)/29)*(threshold*1.32-base)
                if pattern == 9 or (pattern == 6 and channel in ("vibration","temperature","speed")):
                    value = None
                row[channel] = round(value,2) if value is not None else None
            samples.append(row)
        cases.append(dict(id=case_id, equipment_id=asset["id"], title=f"Operating window {index+1:02d}", summary=f"Review the 8-hour acquisition from {asset['id']} in {asset['area']}.", samples=samples,
            maintenance={"last_service_days": 110 if pattern == 3 else 32, "interval_days": 90, "work": "Lubrication service", "reference_gauge": "nominal" if pattern in (5,7) else "unavailable", "calibration_check": "failed" if pattern == 5 else "unverified", "previous_incidents": ["High vibration inspection"] if pattern in (0,2,3) else [], "component_age_hours": 4100+index*7, "rated_life_hours": 12000}))
        truth[case_id] = dict(causes=causes, contradiction=pattern in (5,7), abstain="insufficient_evidence" in causes, expected_channels=active)
    return dict(equipment=equipment, channels={k:v[0] for k,v in CHANNELS.items()}, documents=[dict(id=i,title=t,text=b) for i,t,b in DOCS], scenarios=cases),truth


if __name__ == "__main__":
    corpus, truth = generate()
    for path, data in [(HERE/"corpus.json",corpus),(HERE.parent/"benchmarks"/"ground-truth.json",truth)]:
        path.write_text(json.dumps(data,indent=2)+"\n")
