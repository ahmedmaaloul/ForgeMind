"""Exploratory changes relative to the beginning of a telemetry window."""

from statistics import mean, pstdev

# Illustrative minimum changes in the console's native units.
FLOORS = {"vibration": 0.35, "temperature": 5, "power": 2, "speed": 15, "pressure": 0.5}


def trends(samples):
    result = {}
    if len(samples) >= 22:
        for channel, floor in FLOORS.items():
            first = [row[channel] for row in samples[:16]]
            last = [row[channel] for row in samples[-6:]]
            if None in first or None in last:
                continue
            delta = mean(last) - mean(first)
            cutoff = max(floor, 3 * pstdev(first))
            result[channel] = dict(
                reference=round(mean(first), 3),
                recent=round(mean(last), 3),
                change=round(delta, 3),
                cutoff=round(cutoff, 3),
                direction="rising"
                if delta > cutoff
                else "falling"
                if delta < -cutoff
                else "steady",
            )
    return {
        "method": "First 16 versus final 6 readings. Exploratory change above three baseline standard deviations or the channel floor, whichever is larger.",
        "trends": result,
    }
