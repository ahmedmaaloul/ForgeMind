"""Finite horizon comparisons. Cases have no probability weights or real asset effects."""

from dataclasses import dataclass
from math import exp, inf

from forgemind.contracts.api import EnginePlan, PlanningRequest, TwinPlan
from forgemind.simulation.physics import (
    AMBIENT_C,
    THERMAL_TAU_MIN,
    WINDOW_MINUTES,
    operating_point,
    progress,
    simulate,
)
from forgemind.simulation.prognostics import prognosis


@dataclass(frozen=True)
class Case:
    name: str
    remaining: float  # cycles or severity points until intervention
    rate: float  # per hour at full output
    temperature: float | None = None

    def limit(self, load: float) -> float:
        # A synthetic mechanical fault grows quadratically with load. FD001
        # only supports changing the rate at which cycles are used.
        pace = load if self.temperature is None else load**2
        if self.remaining <= 0:
            return 0
        rate = self.rate * pace
        return round(self.remaining / rate, 9) if rate else inf


def physical_effects(source: TwinPlan, case: Case, load, before, downtime, after):
    """Integrate heat and power up to each event, including partial hours."""
    temperature = case.temperature
    peak = temperature
    energy = 0.0
    severity = 100 - case.remaining
    for duration, duty, rate in ((before, load, case.rate), (downtime, 0, 0), (after, 1, 0)):
        if not duty:
            temperature = AMBIENT_C + (temperature - AMBIENT_C) * exp(
                -60 * duration / THERMAL_TAU_MIN
            )
            if downtime or after:
                severity = 0  # Fault removed as soon as the intervention starts
            continue
        elapsed = 0.0
        while elapsed < duration:
            step = min(1.0, duration - elapsed)
            growth = rate * duty**2 * step
            point = operating_point(
                source.fault,
                (severity + growth / 2) / 100,
                1,
                duty,
                temperature,
                1 - exp(-60 * step / THERMAL_TAU_MIN),
            )
            temperature = point["temperature"]
            peak = max(peak, temperature)
            energy += point["power"] * step
            severity += growth
            elapsed += step
    return dict(
        kwh=round(energy, 3),
        peak_c=round(peak, 2),
        end_c=round(temperature, 2),
        end_severity=round(severity, 2),
    )


def strategy(plan: PlanningRequest, case: Case, name: str, reduce: bool, schedule: bool):
    horizon = 24 * plan.days
    load = 1 - plan.reduction / 100 if reduce else 1
    limit = case.limit(load)
    stop = plan.service_hour if schedule else inf
    before = min(limit, stop, horizon)
    # Half open horizon. Reaching the limit exactly at service still incurs repair.
    if before == horizon:
        event, cost, hours = "none", 0, 0
    elif limit <= stop:
        event, cost, hours = "repair", plan.repair_cost, plan.repair_hours
    else:
        event, cost, hours = "planned", plan.planned_cost, plan.planned_hours
    downtime = min(hours, horizon - before)
    after = horizon - before - downtime
    reduced = before * plan.reduction / 100 if reduce else 0
    effects = {}
    power_cost = 0
    if isinstance(plan.source, TwinPlan):
        effects = physical_effects(plan.source, case, load, before, downtime, after)
        power_cost = effects["kwh"] * plan.source.energy_rate
    else:
        effects["cycles"] = round((before * load + after) * plan.source.cycles_per_day / 24, 3)
    components = dict(
        service=cost,
        outage=downtime * plan.margin_per_hour,
        reduced_output=reduced * plan.margin_per_hour,
        electricity=power_cost,
    )
    cents = {key: round(value * 100) for key, value in components.items()}
    return dict(
        strategy=name,
        event=event,
        hour=None if event == "none" else round(before, 3),
        downtime=round(downtime, 3),
        lost_hours=round(downtime + reduced, 3),
        costs={key: value / 100 for key, value in cents.items()},
        total=sum(cents.values()) / 100,
        **effects,
    )


def compare(plan: PlanningRequest):
    source = plan.source
    inputs = plan.model_dump()
    if isinstance(source, EnginePlan):
        r = prognosis(source.engine, source.cycle, source.mode)
        inputs["source"]["cycle"] = r["cycle"]
        cases = [
            Case(name, r[key], source.cycles_per_day / 24)
            for name, key in (("early", "lower"), ("central", "remaining"), ("late", "upper"))
        ]
    else:
        rows = simulate(
            source.equipment_id, source.fault, source.severity, source.onset_minute, source.seed
        )
        temperature = rows[-1]["temperature"]
        severity = source.severity * 100 * progress(WINDOW_MINUTES, source.onset_minute)
        rate = source.daily_wear / 24
        if source.fault == "none":
            severity = rate = 0
        cases = [
            Case(name, 100 - severity, rate * factor, temperature)
            for name, factor in (("early", 2), ("central", 1), ("late", 0.5))
        ]
    results = []
    for case in cases:
        rows = [
            strategy(plan, case, "continue", False, False),
            strategy(plan, case, "reduce", True, False),
            strategy(plan, case, "service", False, True),
            strategy(plan, case, "bridge", True, True),
        ]
        # Only a stop that still takes place as planned can be repriced.
        alternative = min(row["total"] for row in rows if row["event"] != "planned")
        for row in rows:
            row["break_even_eur"] = (
                round(alternative - row["total"] + row["costs"]["service"], 2)
                if row["event"] == "planned"
                else None
            )
            row["savings"] = round(rows[0]["total"] - row["total"], 2)
        results.append(
            dict(
                name=case.name,
                remaining=round(case.remaining, 4),
                rate_per_day=case.rate * 24,
                start_c=case.temperature,
                rows=rows,
            )
        )
    return dict(inputs=inputs, cases=results)
