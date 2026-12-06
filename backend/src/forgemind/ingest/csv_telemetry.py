"""Parse a telemetry CSV into the corpus's sample shape.

Expected columns, in any order and case: ``minute`` plus the five channels
(``vibration`` mm/s, ``temperature`` °C, ``pressure`` bar, ``power`` kW,
``speed`` rpm). Empty cells are missing readings. Other columns are ignored and
reported back. Commas, semicolons and tabs are accepted as delimiters.

Every problem found is collected (up to ``MAX_PROBLEMS``) so an operator can fix
a file in one pass. Nothing here imports the agent SDK, and nothing is stored.
"""

from __future__ import annotations

import csv
import io
import math
from dataclasses import dataclass
from hashlib import sha256

CHANNELS = ("vibration", "temperature", "pressure", "power", "speed")
MAX_BYTES = 256 * 1024
MAX_ROWS = 2000
MIN_ROWS = 2
MAX_PROBLEMS = 10
# Readings that cannot be negative in the units the console uses.
NON_NEGATIVE = {"vibration", "pressure", "power", "speed"}


@dataclass(frozen=True)
class Problem:
    row: int | None
    column: str | None
    message: str

    def as_dict(self) -> dict[str, object]:
        return {"row": self.row, "column": self.column, "message": self.message}


class TelemetryProblem(ValueError):
    """The file cannot be used. ``problems`` says where and why."""

    def __init__(self, problems: list[Problem]):
        super().__init__(problems[0].message if problems else "Invalid telemetry")
        self.problems = problems


def import_id(equipment_id: str, text: str) -> str:
    """A stable identifier that can never collide with SC-### scenarios or SBX- windows."""
    return "CSV-" + sha256(f"{equipment_id}|{text}".encode()).hexdigest()[:10]


def _number(raw: str) -> float:
    value = float(raw.replace(",", ".") if raw.count(",") == 1 and "." not in raw else raw)
    if not math.isfinite(value):
        raise ValueError
    return value


def parse_telemetry_csv(text: str) -> tuple[list[dict[str, float | None]], list[str]]:
    """Return ``(samples, ignored_columns)`` or raise ``TelemetryProblem``."""
    if len(text.encode()) > MAX_BYTES:
        raise TelemetryProblem([Problem(None, None, f"File is larger than {MAX_BYTES // 1024} KB")])
    text = text.lstrip("﻿").strip()
    if not text:
        raise TelemetryProblem([Problem(None, None, "File is empty")])
    first = text.splitlines()[0]
    try:
        dialect = csv.Sniffer().sniff(first, delimiters=",;\t")
    except csv.Error:
        dialect = csv.excel
    reader = csv.reader(io.StringIO(text), dialect)
    header = [h.strip().lower() for h in next(reader)]
    missing = [c for c in ("minute", *CHANNELS) if c not in header]
    if missing:
        raise TelemetryProblem(
            [Problem(1, c, f"Missing column '{c}'") for c in missing][:MAX_PROBLEMS]
        )
    duplicated = sorted({h for h in header if header.count(h) > 1 and h})
    if duplicated:
        raise TelemetryProblem([Problem(1, h, f"Column '{h}' appears twice") for h in duplicated])
    index = {name: header.index(name) for name in ("minute", *CHANNELS)}
    ignored = [h for h in header if h and h not in index]

    problems: list[Problem] = []
    samples: list[dict[str, float | None]] = []
    previous: float | None = None
    for line, cells in enumerate(reader, start=2):
        if not any(c.strip() for c in cells):
            continue
        if len(samples) >= MAX_ROWS:
            problems.append(Problem(line, None, f"More than {MAX_ROWS} readings"))
            break
        cells = cells + [""] * (len(header) - len(cells))
        row: dict[str, float | None] = {}
        raw_minute = cells[index["minute"]].strip()
        try:
            minute = _number(raw_minute)
            if minute < 0:
                raise ValueError
            if previous is not None and minute <= previous:
                problems.append(Problem(line, "minute", "Minutes must increase row by row"))
            previous = minute
            row["minute"] = minute
        except ValueError:
            problems.append(Problem(line, "minute", f"'{raw_minute}' is not a minute"))
        for channel in CHANNELS:
            raw = cells[index[channel]].strip()
            if not raw:
                row[channel] = None
                continue
            try:
                value = _number(raw)
            except ValueError:
                problems.append(Problem(line, channel, f"'{raw}' is not a number"))
                continue
            if channel in NON_NEGATIVE and value < 0:
                problems.append(Problem(line, channel, f"{channel} cannot be negative"))
                continue
            row[channel] = value
        if len(problems) >= MAX_PROBLEMS:
            break
        samples.append(row)
    if not problems and len(samples) < MIN_ROWS:
        problems.append(Problem(None, None, f"At least {MIN_ROWS} readings are needed"))
    if problems:
        raise TelemetryProblem(problems[:MAX_PROBLEMS])
    return samples, ignored
