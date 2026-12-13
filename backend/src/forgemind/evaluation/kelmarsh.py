"""Build the offline stop log from the original Kelmarsh v4 annual archives."""

import csv
import hashlib
import io
import sys
from datetime import datetime
from pathlib import Path
from statistics import mean, median
from zipfile import ZipFile

from forgemind.application.config import ROOT

# Published archive checksums at https://doi.org/10.5281/zenodo.16807551
ARCHIVES = {
    "Kelmarsh_SCADA_2017_3083.zip": "c78263ee52ee0e48e2cb4bbaa1ba211a",
    "Kelmarsh_SCADA_2018_3084.zip": "972e5280172216a5fe76dcab19c741b0",
}
CATEGORIES = {"Scheduled Maintenance": "planned", "Forced outage": "forced_outage"}


def extract(directory):
    output = io.StringIO()
    writer = csv.writer(output, lineterminator="\n")
    writer.writerow(["order_id", "asset_id", "kind", "stopped_at", "restored_at"])
    for name, checksum in ARCHIVES.items():
        path = directory / name
        with path.open("rb") as f:
            if hashlib.file_digest(f, "md5").hexdigest() != checksum:
                raise ValueError(f"Unexpected archive checksum for {name}")
        with ZipFile(path) as archive:
            members = sorted(n for n in archive.namelist() if n.startswith("Status_Kelmarsh_"))
            if len(members) != 6:
                raise ValueError("Expected six turbine status logs")
            for member in members:
                _, _, asset, period, *_ = member.split("_")
                year = period[:4]
                lines = archive.read(member).decode("utf-8-sig").splitlines()
                if "# Time zone: UTC" not in lines[:9]:
                    raise ValueError("Expected UTC")
                data = csv.DictReader(lines[9:])
                counts = 0
                for row in data:
                    category = row["IEC category"]
                    if row["Status"] != "Stop" or category not in CATEGORIES:
                        continue
                    start, end = row["Timestamp start"], row["Timestamp end"]
                    if not start.startswith(year):
                        continue
                    order = f"K{asset}.{year}.{data.line_num + 9}"
                    interval = [start.replace(" ", "T") + "Z", end.replace(" ", "T") + "Z"]
                    h, m, s = map(int, row["Duration"].split(":"))
                    if (
                        datetime.fromisoformat(end) - datetime.fromisoformat(start)
                    ).total_seconds() != 3600 * h + 60 * m + s:
                        raise ValueError(f"Duration mismatch for {order}")
                    writer.writerow([order, f"KEL0{asset}", CATEGORIES[category], *interval])
                    counts += 1
                print(member, data.line_num - 1, counts)
    text = output.getvalue()
    read_stops(text)
    return text


def read_stops(text):
    """The published subset comprises complete intervals within each calendar year."""
    stops = []
    identifiers = set()
    for row in csv.DictReader(io.StringIO(text)):
        start = datetime.fromisoformat(row["stopped_at"])
        end = datetime.fromisoformat(row["restored_at"])
        if start.year not in (2017, 2018) or end.year != start.year or end <= start:
            raise ValueError("Unexpected Kelmarsh interval")
        if row["kind"] not in CATEGORIES.values() or row["order_id"] in identifiers:
            raise ValueError("Invalid Kelmarsh stop")
        identifiers.add(row["order_id"])
        stops.append(
            dict(
                row,
                stopped_at=start,
                restored_at=end,
                hours=(end - start).total_seconds() / 3600,
                partition="training" if start.year == 2017 else "test",
            )
        )
    return sorted(stops, key=lambda row: (row["stopped_at"], row["order_id"]))


def duration_metrics(rows):
    prior = sorted(
        (r for r in rows if r["partition"] == "training"),
        key=lambda r: (r["restored_at"], r["order_id"]),
    )
    durations = [r["hours"] for r in prior]
    observed = [r["hours"] for r in rows if r["partition"] == "test"]

    def compare(value):
        estimate = round(value, 4)
        return dict(
            estimate=estimate,
            mae=round(mean(abs(x - estimate) for x in observed), 4) if observed else None,
            projected_total=round(estimate * len(observed), 4) if observed else None,
        )

    return dict(
        training=len(prior),
        tested=len(observed),
        total=round(sum(observed), 4) if observed else None,
        models=dict(
            median=compare(median(durations)),
            average=compare(mean(durations)),
            last=compare(durations[-1]),
        )
        if len(prior) >= 3
        else None,
    )


def kelmarsh():
    """Compare 2017 duration estimates against 2018, pooled and per turbine."""
    text = (ROOT / "datasets/kelmarsh.csv").read_text(encoding="utf-8")
    stops = read_stops(text)
    scopes = []
    for asset in [None, *sorted({r["asset_id"] for r in stops})]:
        rows = [r for r in stops if asset is None or r["asset_id"] == asset]
        metrics = {
            kind: duration_metrics([r for r in rows if r["kind"] == kind])
            for kind in CATEGORIES.values()
        }
        scopes.append(
            dict(
                asset=asset,
                metrics=metrics,
                training=sum(m["training"] for m in metrics.values()),
                tested=sum(m["tested"] for m in metrics.values()),
            )
        )
    return dict(
        digest=hashlib.sha256(text.encode()).hexdigest(),
        first=stops[0]["stopped_at"].date(),
        last=max(r["restored_at"] for r in stops).date(),
        scopes=scopes,
        evidence=[{**r, "hours": round(r["hours"], 6)} for r in stops],
    )


if __name__ == "__main__":
    (ROOT / "datasets/kelmarsh.csv").write_text(extract(Path(sys.argv[1])), encoding="utf-8")
