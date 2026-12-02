"""Loading the raw files into SQLite exactly as they were read.

Every field is stored as the text that stood in the file; nothing is trimmed,
converted or dropped here. Each row keeps the number of the line it came from
(1 is the first line after the header) and the number of fields it had, so
that a later rule can point at any row of any file.

    raw_files    one row per file read: path, order, kind, rows read
    raw_gp       the element-set files, one after another
    raw_satcat   the catalogue

A file whose header is not the expected one stops the pipeline: the column
order is the publisher's, and a changed header means a changed format.
"""

import csv
import sqlite3
from pathlib import Path

from . import paths

ELEMENT_COLUMNS = (
    "OBJECT_NAME",
    "OBJECT_ID",
    "EPOCH",
    "MEAN_MOTION",
    "ECCENTRICITY",
    "INCLINATION",
    "RA_OF_ASC_NODE",
    "ARG_OF_PERICENTER",
    "MEAN_ANOMALY",
    "EPHEMERIS_TYPE",
    "CLASSIFICATION_TYPE",
    "NORAD_CAT_ID",
    "ELEMENT_SET_NO",
    "REV_AT_EPOCH",
    "BSTAR",
    "MEAN_MOTION_DOT",
    "MEAN_MOTION_DDOT",
)

CATALOGUE_COLUMNS = (
    "OBJECT_NAME",
    "OBJECT_ID",
    "NORAD_CAT_ID",
    "OBJECT_TYPE",
    "OPS_STATUS_CODE",
    "OWNER",
    "LAUNCH_DATE",
    "LAUNCH_SITE",
    "DECAY_DATE",
    "PERIOD",
    "INCLINATION",
    "APOGEE",
    "PERIGEE",
    "RCS",
    "DATA_STATUS_CODE",
    "ORBIT_CENTER",
    "ORBIT_TYPE",
)

# The element-set files, in the order that breaks a tie between two copies of
# one element set (see pipeline/sql/rules/duplicate.sql). The group comes
# first, then the two name searches.
ELEMENT_FILES = (
    "celestrak/gp_active.csv",
    "celestrak/gp_name_deb.csv",
    "celestrak/gp_name_rb.csv",
)
CATALOGUE_FILE = "celestrak/satcat.csv"


class InputError(Exception):
    """A raw file is not in the form the pipeline was written for."""


def read_rows(path: Path, expected_header: tuple[str, ...]) -> list[list[str]]:
    """The data rows of a CSV file as lists of text, the header checked and left out."""
    with open(path, encoding="utf-8", newline="") as handle:
        reader = csv.reader(handle)
        header = next(reader, None)
        if header is None or tuple(header) != expected_header:
            raise InputError(f"{path.name}: the header is not the expected one: {header}")
        return list(reader)


def _create(conn: sqlite3.Connection) -> None:
    element_fields = ", ".join(f"{name} TEXT" for name in ELEMENT_COLUMNS)
    catalogue_fields = ", ".join(f"{name} TEXT" for name in CATALOGUE_COLUMNS)
    conn.executescript(
        f"""
        CREATE TABLE raw_files (
            path TEXT PRIMARY KEY, file_order INTEGER, kind TEXT, rows_read INTEGER);
        CREATE TABLE raw_gp (
            source_file TEXT, file_order INTEGER, row_number INTEGER, field_count INTEGER,
            {element_fields},
            PRIMARY KEY (file_order, row_number));
        CREATE TABLE raw_satcat (
            row_number INTEGER PRIMARY KEY, field_count INTEGER,
            {catalogue_fields});
        """
    )


def _fit(row: list[str], width: int) -> list[str | None]:
    """A row cut or padded to the table's width; the true field count is stored beside it."""
    return (row + [None] * width)[:width]


def load(conn: sqlite3.Connection, raw_dir: Path) -> None:
    """Creates the staging tables and fills them from the raw folder."""
    _create(conn)
    width = len(ELEMENT_COLUMNS)
    marks = ", ".join("?" * (4 + width))
    for order, name in enumerate(ELEMENT_FILES, start=1):
        rows = read_rows(raw_dir / name, ELEMENT_COLUMNS)
        path = f"{paths.RAW_DIR}/{name}"
        conn.execute("INSERT INTO raw_files VALUES (?, ?, 'elements', ?)", (path, order, len(rows)))
        conn.executemany(
            f"INSERT INTO raw_gp VALUES ({marks})",
            ([path, order, number, len(row), *_fit(row, width)] for number, row in enumerate(rows, 1)),
        )
    width = len(CATALOGUE_COLUMNS)
    marks = ", ".join("?" * (2 + width))
    rows = read_rows(raw_dir / CATALOGUE_FILE, CATALOGUE_COLUMNS)
    conn.execute(
        "INSERT INTO raw_files VALUES (?, ?, 'catalogue', ?)",
        (f"{paths.RAW_DIR}/{CATALOGUE_FILE}", len(ELEMENT_FILES) + 1, len(rows)),
    )
    conn.executemany(
        f"INSERT INTO raw_satcat VALUES ({marks})",
        ([number, len(row), *_fit(row, width)] for number, row in enumerate(rows, 1)),
    )
    conn.commit()
