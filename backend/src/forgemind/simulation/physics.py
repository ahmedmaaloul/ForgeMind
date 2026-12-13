"""Coupled, deterministic telemetry models with injectable faults.

The seeded corpus moves each faulty channel along an independent ramp. Here a
fault acts on a cause (drag, friction, wear, misalignment, fouling, a drifting
transducer or lost acquisition) and every channel responds through the same
small set of physical relations:

* speed sags slightly as load, friction and bearing drag rise;
* electrical power follows load and speed plus the losses each fault adds;
* housing temperature lags a steady state set by heat input and thermal
  resistance (first-order, time constant ``THERMAL_TAU_MIN``);
* vibration grows with wear, friction and load-dependent misalignment;
* line pressure follows the pump affinity law (pressure ~ speed squared).

Nothing here imports the agent SDK, so the simulation stays independent of the
engine. Identical inputs produce byte-identical windows.
"""

from __future__ import annotations

import math
import random
from hashlib import sha256
from typing import Literal

Fault = Literal[
    "none",
    "bearing_degradation",
    "lubrication_failure",
    "cooling_degradation",
    "misalignment",
    "transducer_drift",
    "signal_dropout",
]
FAULTS: tuple[Fault, ...] = (
    "none",
    "bearing_degradation",
    "lubrication_failure",
    "cooling_degradation",
    "misalignment",
    "transducer_drift",
    "signal_dropout",
)

SAMPLES = 48
STEP_MINUTES = 10
WINDOW_MINUTES = (SAMPLES - 1) * STEP_MINUTES

# The nominal operating point shared with the seeded corpus (datasets/generate.py).
AMBIENT_C = 25.0
NOMINAL = {
    "temperature": 64.0,
    "vibration": 2.2,
    "pressure": 6.0,
    "power": 18.0,
    "speed": 1480.0,
}
THERMAL_TAU_MIN = 60.0
# Relative measurement noise (one standard deviation) per channel.
NOISE = {
    "temperature": 0.006,
    "vibration": 0.02,
    "pressure": 0.01,
    "power": 0.01,
    "speed": 0.004,
}
DROPOUT_CHANNELS = ("vibration", "temperature", "speed")


def progress(minute: float, onset: float) -> float:
    """How far a fault has developed: 0 until onset, rising to 1 at the window's end."""
    if minute <= onset:
        return 0.0
    return min(1.0, (minute - onset) / max(STEP_MINUTES, WINDOW_MINUTES - onset))


def sandbox_id(equipment_id: str, fault: str, severity: float, onset: int, seed: int) -> str:
    """A stable identifier that can never collide with the SC-### scenarios."""
    key = f"{equipment_id}|{fault}|{severity:.4f}|{onset}|{seed}"
    return "SBX-" + sha256(key.encode()).hexdigest()[:10]


def operating_point(
    fault: Fault, s: float, x: float, load: float, temperature: float, lag: float
) -> dict[str, float]:
    """Noise free response at severity s and fault progress x for one thermal step."""
    wear = 2.0 * s * x**1.6 if fault == "bearing_degradation" else 0.0
    friction = 1.1 * s * x**1.4 if fault == "lubrication_failure" else 0.0
    misalign = s * x if fault == "misalignment" else 0.0
    fouling = 1.2 * s * x if fault == "cooling_degradation" else 0.0
    drift = 0.6 * s * x if fault == "transducer_drift" else 0.0

    speed = NOMINAL["speed"] * (1 - 0.01 * (load - 1) - 0.02 * friction - 0.005 * wear)
    ratio = speed / NOMINAL["speed"]
    power = NOMINAL["power"] * load * ratio * (1 + 0.7 * misalign + 0.12 * friction + 0.04 * wear)
    # Heat input relative to nominal: part of the extra electrical loss heats the
    # housing, friction and worn bearings add heat directly, and fouling raises
    # the thermal resistance between the housing and the coolant.
    heat = 1 + 0.5 * (power / NOMINAL["power"] - 1) + friction + 0.08 * wear
    steady = AMBIENT_C + (NOMINAL["temperature"] - AMBIENT_C) * heat * (1 + fouling)
    temperature += (steady - temperature) * lag
    vibration = (
        NOMINAL["vibration"]
        * math.sqrt(max(load, 0.5))
        * (1 + wear + 1.3 * friction + 1.6 * misalign * load)
    )
    true_pressure = NOMINAL["pressure"] * ratio**2 * (1 + 0.02 * (load - 1))

    return {
        "temperature": temperature,
        "vibration": vibration,
        "pressure": true_pressure * (1 + drift),
        "power": power,
        "speed": speed,
    }


def simulate(
    equipment_id: str,
    fault: Fault = "none",
    severity: float = 0.0,
    onset_minute: int = 180,
    seed: int = 0,
) -> list[dict[str, float | None]]:
    """Return 48 samples, one every 10 minutes, in the corpus's sample shape."""
    if fault not in FAULTS:
        raise ValueError(f"Unknown fault: {fault}")
    if not 0 <= severity <= 1:
        raise ValueError("Severity must be between 0 and 1")
    if not 0 <= onset_minute < WINDOW_MINUTES:
        raise ValueError("Onset must fall inside the window")
    # String seeds are hashed with SHA-512, so results do not depend on PYTHONHASHSEED.
    rng = random.Random(f"{equipment_id}|{fault}|{severity:.4f}|{onset_minute}|{seed}")
    s = 0.0 if fault == "none" else severity
    lag = 1 - math.exp(-STEP_MINUTES / THERMAL_TAU_MIN)
    temperature = NOMINAL["temperature"]
    rows: list[dict[str, float | None]] = []
    for k in range(SAMPLES):
        minute = k * STEP_MINUTES
        x = progress(minute, onset_minute)
        # A slow duty cycle with small random load changes.
        load = 1 + 0.04 * math.sin(2 * math.pi * minute / 240) + rng.gauss(0, 0.01)
        physical = operating_point(fault, s, x, load, temperature, lag)
        temperature = physical["temperature"]
        row: dict[str, float | None] = {"minute": minute}
        for channel, value in physical.items():
            noisy = value * (1 + rng.gauss(0, NOISE[channel]))
            row[channel] = round(noisy, 2)
        if fault == "signal_dropout" and minute > onset_minute:
            for channel in DROPOUT_CHANNELS:
                if rng.random() < 0.25 + 0.75 * s:
                    row[channel] = None
        rows.append(row)
    return rows
