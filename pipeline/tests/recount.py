"""A second count of everything the pipeline writes, made without the pipeline.

``recount(raw_dir)`` reads the four raw CSV files with the standard library's
CSV reader and applies the rules of ``docs/data.md`` in plain Python: no
SQLite, no SQL file and no function of the pipeline package is used. The test
in ``test_recount.py`` requires the two to agree on every row of every table
and on every answer, for whatever raw files are present.

It exists so that the figures of a download are checked by a second method and
not typed in: after a data refresh nothing here is edited, the test is run.
The rules are written a second time here on purpose; this file is the check,
``pipeline/sql`` is the statement.
"""

import csv
import re
from collections import Counter, defaultdict
from datetime import date
from pathlib import Path

ELEMENT_FILES = ("gp_active.csv", "gp_name_deb.csv", "gp_name_rb.csv")
DECIMAL_FIELDS = (
    "MEAN_MOTION", "ECCENTRICITY", "INCLINATION", "RA_OF_ASC_NODE", "ARG_OF_PERICENTER",
    "MEAN_ANOMALY", "BSTAR", "MEAN_MOTION_DOT", "MEAN_MOTION_DDOT",
)  # fmt: skip
WHOLE_FIELDS = ("EPHEMERIS_TYPE", "ELEMENT_SET_NO", "REV_AT_EPOCH")
WORKING = ("+", "P", "B", "S", "X")
KINDS = {"R/B": "rocket_body", "DEB": "debris", "UNK": "unknown"}

DECIMAL = re.compile(r"[+-]?(\d+\.?\d*|\.\d+)([eE][+-]?\d+)?")
EPOCH = re.compile(r"(\d{4})-(\d\d)-(\d\d)T(\d\d):(\d\d):(\d\d)\.\d{6}")


def read(path: Path) -> tuple[list[str], list[list[str]]]:
    with open(path, encoding="utf-8", newline="") as handle:
        rows = list(csv.reader(handle))
    return rows[0], rows[1:]


def epoch_is_real(text: str) -> bool:
    match = EPOCH.fullmatch(text)
    if not match:
        return False
    year, month, day, hour, minute, second = (int(part) for part in match.groups())
    try:
        date(year, month, day)
    except ValueError:
        return False
    return hour < 24 and minute < 60 and second < 60


def readable(row: list[str], index: dict[str, int]) -> bool:
    return (
        len(row) == 17
        and re.fullmatch(r"\d+", row[index["NORAD_CAT_ID"]]) is not None
        and epoch_is_real(row[index["EPOCH"]])
        and all(DECIMAL.fullmatch(row[index[name]]) for name in DECIMAL_FIELDS)
        and all(re.fullmatch(r"\d+", row[index[name]]) for name in WHOLE_FIELDS)
    )


def recount(raw_dir: Path) -> dict:
    """Every table and answer of a build, recounted from ``raw_dir/celestrak``."""
    folder = raw_dir / "celestrak"

    # --- the catalogue ---------------------------------------------------------
    header, rows = read(folder / "satcat.csv")
    catalogue: dict[int, dict] = {}
    for row in rows:
        item = dict(zip(header, row))
        number = int(item["NORAD_CAT_ID"])
        item["decayed"] = item["DECAY_DATE"] != ""
        item["docked"] = not item["decayed"] and item["ORBIT_TYPE"] == "DOC"
        item["in_orbit"] = (
            not item["decayed"] and item["ORBIT_CENTER"] == "EA" and item["ORBIT_TYPE"] == "ORB"
        )
        kind = ""
        if item["in_orbit"]:
            if item["OBJECT_TYPE"] == "PAY":
                status = item["OPS_STATUS_CODE"]
                if status.upper() in WORKING:
                    kind = "payload_working"
                elif status == "-":
                    kind = "payload_not_working"
                elif status == "":
                    kind = "payload_status_not_recorded"
            else:
                kind = KINDS[item["OBJECT_TYPE"]]
        item["kind"] = kind
        item["operator"] = "Starlink" if item["OBJECT_NAME"].startswith("STARLINK") else ""
        item["year"] = int(item["LAUNCH_DATE"][:4])
        catalogue[number] = item
    objects = list(catalogue.values())

    # --- the element sets --------------------------------------------------------
    read_rows = []  # (file order, row number, file name, fields)
    rows_per_file = []
    index: dict[str, int] = {}
    for order, name in enumerate(ELEMENT_FILES, start=1):
        header, rows = read(folder / name)
        index = {column: place for place, column in enumerate(header)}
        rows_per_file.append(len(rows))
        read_rows += [(order, number, name, row) for number, row in enumerate(rows, start=1)]
    rejects = []  # (rule, file name, row number)
    by_number = defaultdict(list)
    for entry in read_rows:
        if readable(entry[3], index):
            by_number[int(entry[3][index["NORAD_CAT_ID"]])].append(entry)
        else:
            rejects.append(("unreadable", entry[2], entry[1]))
    kept: dict[int, tuple] = {}
    for number, copies in by_number.items():
        newest = max(copy[3][index["EPOCH"]] for copy in copies)
        first = min((c for c in copies if c[3][index["EPOCH"]] == newest), key=lambda c: c[:2])
        rejects += [("duplicate", c[2], c[1]) for c in copies if c is not first]
        item = catalogue.get(number)
        if item is None:
            rule = "not_in_catalogue"
        elif item["decayed"]:
            rule = "decayed"
        elif item["docked"]:
            rule = "docked"
        elif not item["in_orbit"]:
            rule = "not_in_earth_orbit"
        else:
            kept[number] = first
            continue
        rejects.append((rule, first[2], first[1]))
    drawn_numbers = sorted(kept)

    reclassified = []
    from_active = {
        number for number, copies in by_number.items() if any(copy[0] == 1 for copy in copies)
    }
    for number in drawn_numbers:
        name = kept[number][3][index["OBJECT_NAME"]]
        debris, rocket_body = name.find("DEB"), name.find("R/B")
        if debris >= 0 or rocket_body >= 0:
            suggested = "DEB" if debris > rocket_body else "R/B"
            if suggested != catalogue[number]["OBJECT_TYPE"]:
                reclassified.append(("name_suggests_other_type", number, suggested))
        if number in from_active and catalogue[number]["kind"] != "payload_working":
            reclassified.append(("active_group_not_working", number, "active group"))

    # --- the history ---------------------------------------------------------------
    last_day = max(
        max(item["DECAY_DATE"] for item in objects), max(item["LAUNCH_DATE"] for item in objects)
    )
    history = []
    for year in range(min(item["year"] for item in objects), int(last_day[:4]) + 1):
        through = min(f"{year}-12-31", last_day)
        counts = Counter()
        for item in objects:
            kind = item["OBJECT_TYPE"]
            if kind not in ("PAY", "R/B"):
                continue
            if item["year"] == year:
                counts[kind, "launched"] += 1
            still_up = item["in_orbit"] or (
                item["decayed"] and item["DECAY_DATE"] > through and item["ORBIT_CENTER"] == "EA"
            )
            if item["LAUNCH_DATE"] <= through and still_up:
                counts[kind, "up"] += 1
        if counts["PAY", "up"] + counts["R/B", "up"] == 0:
            continue
        history.append(
            [year, through, counts["PAY", "up"], counts["R/B", "up"],
             counts["PAY", "launched"], counts["R/B", "launched"]]
        )  # fmt: skip

    # --- the answers ---------------------------------------------------------------
    in_orbit = [(number, item) for number, item in catalogue.items() if item["in_orbit"]]
    by_kind = Counter(item["kind"] for _, item in in_orbit)
    drawn_by_kind = Counter(catalogue[number]["kind"] for number in drawn_numbers)
    working = [(n, item) for n, item in in_orbit if item["kind"] == "payload_working"]
    working_drawn = [(n, item) for n, item in working if n in kept]
    per_year = Counter(item["year"] for _, item in working_drawn)
    since = None
    running = 0
    for year in sorted(per_year, reverse=True):
        running += per_year[year]
        if running * 2 >= len(working_drawn):
            since = [year, running, len(working_drawn)]
            break
    clouds = Counter(
        (item["OBJECT_NAME"], item["LAUNCH_DATE"]) for _, item in in_orbit if item["kind"] == "debris"
    )
    cloud = min(clouds.items(), key=lambda entry: (-entry[1], entry[0])) if clouds else None
    oldest_number, oldest = min(in_orbit, key=lambda entry: (entry[1]["LAUNCH_DATE"], entry[0]))
    full_years = (
        int(last_day[:4]) - oldest["year"] - (1 if last_day[5:] < oldest["LAUNCH_DATE"][5:] else 0)
    )
    answers = {
        "objects_by_kind": sorted(
            ([kind, total, drawn_by_kind[kind]] for kind, total in by_kind.items()),
            key=lambda row: (-row[1], row[0]),
        ),
        "starlink_share": [[
            sum(item["operator"] == "Starlink" for _, item in working_drawn),
            len(working_drawn),
            sum(item["operator"] == "Starlink" for _, item in working),
            len(working),
        ]],
        "working_launched_since": [since] if since else [],
        "junk_share": [[
            by_kind["debris"],
            by_kind["rocket_body"],
            by_kind["payload_not_working"],
            by_kind["debris"] + by_kind["rocket_body"] + by_kind["payload_not_working"],
            len(in_orbit),
        ]],
        "largest_debris_cloud": (
            [[cloud[0][0], cloud[0][1], cloud[1], by_kind["debris"]]] if cloud else []
        ),
        "oldest_in_orbit": [[
            oldest["OBJECT_NAME"], oldest_number, oldest["kind"], oldest["LAUNCH_DATE"],
            full_years, last_day,
        ]],
        "this_year_up_and_down": [[
            int(last_day[:4]),
            sum(item["LAUNCH_DATE"][:4] == last_day[:4] for item in objects),
            sum(item["DECAY_DATE"][:4] == last_day[:4] for item in objects),
            last_day,
        ]],
    }  # fmt: skip

    return {
        "rows_per_file": rows_per_file,
        "elements": [kept[number][3] for number in drawn_numbers],
        "catalogue": [
            [
                str(number), item["OBJECT_NAME"], item["OBJECT_ID"], item["OBJECT_TYPE"],
                item["OPS_STATUS_CODE"], item["OWNER"], item["LAUNCH_DATE"], item["DECAY_DATE"],
                item["ORBIT_CENTER"], item["ORBIT_TYPE"], item["DATA_STATUS_CODE"],
                str(int(item["in_orbit"])), item["kind"], item["operator"],
                str(int(number in kept)), str(item["year"]),
            ]
            for number, item in sorted(catalogue.items())
        ],
        "drawn": [
            [str(n), catalogue[n]["kind"], catalogue[n]["operator"], str(catalogue[n]["year"])]
            for n in drawn_numbers
        ],
        "history": [[str(value) for value in row] for row in history],
        "rejects": sorted(rejects),
        "reclassified": sorted(reclassified),
        "in_earth_orbit_by_class": dict(by_kind),
        "drawn_by_class": dict(drawn_by_kind),
        "answers": answers,
    }  # fmt: skip
