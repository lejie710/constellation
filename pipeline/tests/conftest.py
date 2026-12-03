"""Shared helpers of the snapshot tests.

``raw_folder`` writes a small ``data/raw`` of hand-made rows in the publisher's
own form (same headers, CRLF line endings), so each rule can be tested on the
few rows that matter to it. ``real_build`` builds once from the repository's
real raw files and is shared by every test that looks at real figures.
"""

import csv
import io
import json
import sqlite3
from pathlib import Path

import pytest

from pipeline import geography, paths, snapshot, staging

REPO_ROOT = paths.REPO_ROOT

ELEMENT_DEFAULTS = {
    "OBJECT_NAME": "OBJECT",
    "OBJECT_ID": "2020-001A",
    "EPOCH": "2026-11-30T12:00:00.000000",
    "MEAN_MOTION": "15.5",
    "ECCENTRICITY": ".0001",
    "INCLINATION": "51.6",
    "RA_OF_ASC_NODE": "10.0",
    "ARG_OF_PERICENTER": "20.0",
    "MEAN_ANOMALY": "30.0",
    "EPHEMERIS_TYPE": "0",
    "CLASSIFICATION_TYPE": "U",
    "NORAD_CAT_ID": "1",
    "ELEMENT_SET_NO": "999",
    "REV_AT_EPOCH": "100",
    "BSTAR": ".1E-3",
    "MEAN_MOTION_DOT": ".1E-5",
    "MEAN_MOTION_DDOT": "0",
}

CATALOGUE_DEFAULTS = {
    "OBJECT_NAME": "OBJECT",
    "OBJECT_ID": "2020-001A",
    "NORAD_CAT_ID": "1",
    "OBJECT_TYPE": "PAY",
    "OPS_STATUS_CODE": "+",
    "OWNER": "US",
    "LAUNCH_DATE": "2020-01-01",
    "LAUNCH_SITE": "AFETR",
    "DECAY_DATE": "",
    "PERIOD": "95.0",
    "INCLINATION": "51.6",
    "APOGEE": "420",
    "PERIGEE": "410",
    "RCS": "",
    "DATA_STATUS_CODE": "",
    "ORBIT_CENTER": "EA",
    "ORBIT_TYPE": "ORB",
}


def element(number: int, **fields: str) -> dict[str, str]:
    """One element-set row; any field not given takes an ordinary value."""
    return {**ELEMENT_DEFAULTS, "NORAD_CAT_ID": str(number), **fields}


def catalogued(number: int, **fields: str) -> dict[str, str]:
    """One catalogue row: by default a working payload in Earth orbit."""
    return {**CATALOGUE_DEFAULTS, "NORAD_CAT_ID": str(number), **fields}


def csv_text(header: tuple[str, ...], rows: list) -> bytes:
    """Rows in the publisher's form. A row given as a plain list is written as it is."""
    buffer = io.StringIO(newline="")
    writer = csv.writer(buffer, lineterminator="\r\n")
    writer.writerow(header)
    for row in rows:
        writer.writerow([row[name] for name in header] if isinstance(row, dict) else row)
    return buffer.getvalue().encode("utf-8")


def square(west: float, south: float, east: float, north: float) -> list:
    """The outline of a box of longitudes and latitudes, closed, as a GeoJSON ring."""
    return [[west, south], [east, south], [east, north], [west, north], [west, south]]


def area(name_field: str, name: str, *rings: list) -> dict:
    """One Natural Earth area: the first ring is its outline, any others are holes."""
    return {
        "type": "Feature",
        "properties": {name_field: name},
        "geometry": {"type": "Polygon", "coordinates": list(rings)},
    }


def place(name: str, country: str, latitude: float, longitude: float, population: int) -> dict:
    """One Natural Earth populated place."""
    return {
        "type": "Feature",
        "properties": {
            "name": name,
            "adm0name": country,
            "latitude": latitude,
            "longitude": longitude,
            "pop_max": population,
        },
        "geometry": {"type": "Point", "coordinates": [longitude, latitude]},
    }


def feature_collection(features: list) -> bytes:
    return json.dumps({"type": "FeatureCollection", "features": features}).encode("utf-8")


# A small Earth for the builds from hand-made rows: one country in one sea, and two towns.
SMALL_COUNTRIES = (area("ADMIN", "Northland", square(0, 0, 10, 10)),)
SMALL_SEAS = (area("name", "Wide Sea", square(-20, -20, 30, 30)),)
SMALL_PLACES = (place("Alpha", "Northland", 5, 5, 1000), place("Beta", "Northland", 2, 2, 5000))


def geography_files(
    folder: Path, *, countries=SMALL_COUNTRIES, seas=SMALL_SEAS, places=SMALL_PLACES
) -> Path:
    """Writes the three Natural Earth files of a raw folder and returns the data root."""
    raw = folder / paths.RAW_DIR
    (raw / "naturalearth").mkdir(parents=True, exist_ok=True)
    (raw / geography.COUNTRIES_FILE).write_bytes(feature_collection(list(countries)))
    (raw / geography.MARINE_FILE).write_bytes(feature_collection(list(seas)))
    (raw / geography.PLACES_FILE).write_bytes(feature_collection(list(places)))
    return folder


def raw_folder(
    folder: Path,
    *,
    catalogue: list,
    active: list = (),
    debris_search: list = (),
    rocket_body_search: list = (),
) -> Path:
    """Writes a small raw folder under ``folder`` and returns ``folder`` as the data root."""
    raw = folder / paths.RAW_DIR
    (raw / "celestrak").mkdir(parents=True)
    geography_files(folder)
    contents = dict(zip(staging.ELEMENT_FILES, (active, debris_search, rocket_body_search)))
    entries = []
    for name, rows in contents.items():
        (raw / name).write_bytes(csv_text(staging.ELEMENT_COLUMNS, list(rows)))
    (raw / staging.CATALOGUE_FILE).write_bytes(csv_text(staging.CATALOGUE_COLUMNS, list(catalogue)))
    for minute, name in enumerate((*staging.ELEMENT_FILES, staging.CATALOGUE_FILE)):
        entries.append(
            {
                "path": name,
                "publisher": "Test",
                "url": "https://example.invalid/" + name,
                "retrieved_utc": f"2026-12-01T00:0{minute}:00Z",
                "http_status": 200,
                "bytes": (raw / name).stat().st_size,
                "what": "hand-made rows",
            }
        )
    (raw / "sources.json").write_text(
        json.dumps({"schema_version": 1, "publishers": {"Test": {"terms": ""}}, "files": entries}),
        encoding="utf-8",
    )
    return folder


def rows_of(data: bytes) -> list[dict[str, str]]:
    """A written CSV file as a list of rows by column name."""
    return list(csv.DictReader(io.StringIO(data.decode("utf-8"), newline="")))


def by_number(data: bytes, column: str = "norad_cat_id") -> dict[str, dict[str, str]]:
    return {row[column]: row for row in rows_of(data)}


def build_from(folder: Path, **contents) -> snapshot.Build:
    return snapshot.build(REPO_ROOT, raw_folder(folder, **contents))


def working_database(folder: Path, **contents) -> sqlite3.Connection:
    """The staging tables and every stage, for a test that looks inside the pipeline."""
    conn = sqlite3.connect(":memory:")
    staging.load(conn, raw_folder(folder, **contents) / paths.RAW_DIR)
    snapshot.run_stages(conn, REPO_ROOT)
    return conn


@pytest.fixture(scope="session")
def real_build() -> snapshot.Build:
    return snapshot.build(REPO_ROOT)
