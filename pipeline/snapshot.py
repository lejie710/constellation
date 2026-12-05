"""Raw files in, snapshot out.

Python does three things here and decides nothing about the data: it loads
the raw files into SQLite (``staging.py``), runs the SQL of ``pipeline/sql``
in order, and writes the resulting tables out through ``files.py``. Every
rule about a row is a ``.sql`` file.

Order of a build:

1. load the raw files into the staging tables;
2. ``checks/inputs``: stop if a catalogue row cannot be read;
3. ``rules/*.sql``: each creates the view that states one rule;
4. ``stages/NN_*.sql``, by number: each creates one table from the views;
5. ``checks/results``: stop if a row is unaccounted for or the tables disagree;
6. write the tables as CSV, then load those very bytes into a second, empty
   database and run ``questions/*.sql`` there, as a browser would;
7. count every rule's rows, require the accounting to balance, write the JSON.

``build`` returns bytes and touches no file; ``write`` and ``compare`` do the
rest. Nothing reads the clock: the same raw files give the same bytes.
"""

import csv
import io
import re
import sqlite3
from dataclasses import dataclass, field
from email.utils import parsedate_to_datetime
from pathlib import Path

from . import accounting_report, files, geography, paths, rawfiles, staging

SCHEMA_VERSION = 2

# The object kinds in the order the page lists them (ObjectClass in src/core/types.ts).
OBJECT_CLASSES = (
    "payload_working",
    "payload_not_working",
    "payload_status_not_recorded",
    "rocket_body",
    "debris",
    "unknown",
)

# The order in which the accounting lists the rules: the order they are applied in.
RULE_ORDER = (
    "unreadable",
    "duplicate",
    "not_in_catalogue",
    "decayed",
    "docked",
    "not_in_earth_orbit",
    "name_suggests_other_type",
    "active_group_not_working",
)
REMOVING = ("dropped", "merged")
LISTING = ("reclassified", "noted")

CATALOGUE_HEADER = (
    "norad_cat_id",
    "object_name",
    "object_id",
    "object_type",
    "ops_status_code",
    "owner",
    "launch_date",
    "decay_date",
    "orbit_center",
    "orbit_type",
    "data_status_code",
    "in_earth_orbit",
    "object_class",
    "operator",
    "has_elements",
    "launch_year",
)
DRAWN_HEADER = ("norad_cat_id", "object_class", "operator", "launch_year")
# The element sets written column by column, in two files: the rows of elements.csv, in
# the same order. The first holds the columns an orbit is computed from, which the first
# picture waits for; the second holds the other columns, asked for after the first points.
ELEMENT_ORBIT_FILE = "elements.orbit.txt"
ELEMENT_OTHER_FILE = "elements.other.txt"
# What the orbit model reads of an element set, with the catalogue number and the kind of
# model the set is for. Every column not named here goes to the second file.
ELEMENT_ORBIT_COLUMNS = (
    "EPOCH",
    "MEAN_MOTION",
    "ECCENTRICITY",
    "INCLINATION",
    "RA_OF_ASC_NODE",
    "ARG_OF_PERICENTER",
    "MEAN_ANOMALY",
    "EPHEMERIS_TYPE",
    "NORAD_CAT_ID",
    "BSTAR",
    "MEAN_MOTION_DOT",
    "MEAN_MOTION_DDOT",
)
HISTORY_HEADER = (
    "year",
    "through_date",
    "payloads_in_earth_orbit",
    "rocket_bodies_in_earth_orbit",
    "payloads_launched",
    "rocket_bodies_launched",
)
REJECTS_HEADER = ("rule_id", "source_file", "row_number", "norad_cat_id", "object_name", "detail")
RECLASSIFIED_HEADER = (
    "rule_id",
    "norad_cat_id",
    "object_name",
    "suggested",
    "catalogue_object_type",
    "object_class",
)


class BuildError(Exception):
    """The pipeline stopped. ``problems`` names every row or count that stopped it."""

    def __init__(self, title: str, problems: list[str]):
        super().__init__(title)
        self.title = title
        self.problems = problems


@dataclass
class Rule:
    """One rule as its SQL file states it."""

    id: str
    sentence: str
    effect: str
    sql_file: str


@dataclass
class Build:
    """Everything one build produces, as bytes, by file name."""

    snapshot: dict[str, bytes] = field(default_factory=dict)
    evidence: dict[str, bytes] = field(default_factory=dict)
    summary: dict = field(default_factory=dict)


# --- reading the SQL -------------------------------------------------------


def sql_files(root: Path, folder: str) -> list[Path]:
    return sorted((root / paths.SQL_DIR / folder).glob("*.sql"))


def read_sql(path: Path) -> str:
    """The text of an SQL file with LF line endings, whatever the checkout did."""
    return path.read_text(encoding="utf-8").replace("\r\n", "\n")


def read_rules(root: Path) -> dict[str, Rule]:
    """Every rule file's own statement of its rule: the ``-- rule:`` and ``-- effect:`` lines."""
    rules = {}
    for path in sql_files(root, "rules"):
        text = read_sql(path)
        sentence = re.search(r"(?m)^-- rule: (.+)$", text)
        effect = re.search(r"(?m)^-- effect: (\w+)$", text)
        if not sentence or not effect:
            raise BuildError(
                "a rule file does not state its rule",
                [f"{path.name}: needs a '-- rule:' line and an '-- effect:' line"],
            )
        rules[path.stem] = Rule(
            id=path.stem,
            sentence=sentence.group(1).strip(),
            effect=effect.group(1),
            sql_file=f"{paths.SQL_DIR}/rules/{path.name}",
        )
    return rules


def run_checks(conn: sqlite3.Connection, root: Path, folder: str) -> None:
    """Runs every check of a folder; a check that returns a row stops the build."""
    problems = []
    for path in sql_files(root, folder):
        for (problem,) in conn.execute(read_sql(path)):
            problems.append(f"{path.stem}: {problem}")
    if problems:
        raise BuildError(f"a check in {paths.SQL_DIR}/{folder} found rows", problems)


def run_stages(conn: sqlite3.Connection, root: Path) -> None:
    run_checks(conn, root, "checks/inputs")
    for path in sql_files(root, "rules"):
        conn.executescript(read_sql(path))
    for path in sql_files(root, "stages"):
        conn.executescript(read_sql(path))
    run_checks(conn, root, "checks/results")


def table(conn: sqlite3.Connection, sql: str) -> tuple[list[str], list[tuple]]:
    cursor = conn.execute(sql)
    return [column[0] for column in cursor.description], cursor.fetchall()


def report(conn: sqlite3.Connection, root: Path, name: str) -> dict:
    columns, rows = table(conn, read_sql(root / paths.SQL_DIR / "reports" / f"{name}.sql"))
    return {
        "sql_file": f"{paths.SQL_DIR}/reports/{name}.sql",
        "columns": columns,
        "rows": [list(row) for row in rows],
    }


# --- the questions ---------------------------------------------------------


def question_database(root: Path, catalogue_csv: bytes, elements_csv: bytes) -> sqlite3.Connection:
    """An empty database filled from the shipped files, the way a browser fills its own."""
    conn = sqlite3.connect(":memory:")
    conn.executescript(read_sql(root / paths.SQL_DIR / "schema.sql"))
    for name, data in (("catalogue", catalogue_csv), ("elements", elements_csv)):
        rows = csv.reader(io.StringIO(data.decode(files.ENCODING), newline=""))
        header = next(rows)
        marks = ", ".join("?" * len(header))
        conn.executemany(f"INSERT INTO {name} ({', '.join(header)}) VALUES ({marks})", rows)
    # The one column that is not in the file: drawn, here equal to has_elements.
    conn.execute(read_sql(root / paths.SQL_DIR / "drawn" / "reset.sql"))
    conn.commit()
    return conn


def lit_objects(root: Path, conn: sqlite3.Connection, question: str) -> dict | None:
    """What a question's file in ``lights/`` returns: the objects its answer is about.

    The catalogue numbers themselves are many, so the answers file carries
    their count, how many of them have an element set, and a SHA-256 of the
    numbers as decimal text, one to a line, in the order returned.
    """
    path = root / paths.SQL_DIR / "lights" / f"{question}.sql"
    if not path.exists():
        return None
    text = read_sql(path)
    columns, rows = table(conn, text)
    if columns != ["norad_cat_id"]:
        raise BuildError(
            "a file in lights/ must return the one column norad_cat_id",
            [f"{path.name}: {columns!r}"],
        )
    numbers = [row[0] for row in rows]
    if len(set(numbers)) != len(numbers):
        raise BuildError("a file in lights/ returned an object twice", [path.name])
    with_elements = {
        row[0] for row in conn.execute("SELECT norad_cat_id FROM catalogue WHERE has_elements = 1")
    }
    return {
        "sql_sha256": files.sha256_bytes(text.encode(files.ENCODING)),
        "objects": len(numbers),
        "with_elements": sum(1 for number in numbers if number in with_elements),
        "numbers_sha256": files.sha256_bytes(
            "".join(f"{number}\n" for number in numbers).encode(files.ENCODING)
        ),
    }


def answer_questions(root: Path, conn: sqlite3.Connection) -> list[dict]:
    answers = []
    for path in sql_files(root, "questions"):
        text = read_sql(path)
        columns, rows = table(conn, text)
        for row in rows:
            for value in row:
                if isinstance(value, float):
                    raise BuildError(
                        "a question returned a number that is not whole",
                        [f"{path.name}: {value!r}; return whole numbers and text only, so that "
                         "every database engine prints the same answer"],
                    )
        answer = {
            "id": path.stem,
            "sql_sha256": files.sha256_bytes(text.encode(files.ENCODING)),
            "columns": columns,
            "rows": [list(row) for row in rows],
        }
        lights = lit_objects(root, conn, path.stem)
        if lights is not None:
            answer["lights"] = lights
        answers.append(answer)
    stray = sorted(
        path.name
        for path in sql_files(root, "lights")
        if not (root / paths.SQL_DIR / "questions" / path.name).exists()
    )
    if stray:
        raise BuildError("a file in lights/ has no question of the same name", stray)
    return answers


# --- dates of the inputs ---------------------------------------------------


def last_modified(root: Path, entry: dict) -> str | None:
    """The Last-Modified line of a raw file's saved response headers, as ISO 8601 UTC."""
    headers = entry.get("response_headers")
    if not headers:
        return None
    text = (root / paths.RAW_DIR / headers).read_text(encoding="utf-8")
    match = re.search(r"(?im)^last-modified:\s*(.+?)\s*$", text)
    if not match:
        return None
    return parsedate_to_datetime(match.group(1)).strftime("%Y-%m-%dT%H:%M:%SZ")


def input_records(root: Path) -> list[dict]:
    """The four raw files the snapshot is made from, with size, SHA-256 and download time."""
    by_path = {entry["path"]: entry for entry in rawfiles.load_sources(root)["files"]}
    records = []
    for name in (*staging.ELEMENT_FILES, staging.CATALOGUE_FILE):
        path = root / paths.RAW_DIR / name
        entry = by_path[name]
        record = {
            "path": f"{paths.RAW_DIR}/{name}",
            "bytes": path.stat().st_size,
            "sha256": files.sha256_file(path),
            "retrieved_utc": entry["retrieved_utc"],
        }
        modified = last_modified(root, entry)
        if modified:
            record["last_modified_utc"] = modified
        records.append(record)
    return records


# --- the build -------------------------------------------------------------


def count_by_class(conn: sqlite3.Connection, where: str) -> dict[str, int]:
    counts = dict.fromkeys(OBJECT_CLASSES, 0)
    for name, rows in conn.execute(
        f"SELECT object_class, count(*) FROM catalogue WHERE {where} GROUP BY object_class"
    ):
        counts[name] = rows
    return counts


def build(root: Path, data_root: Path | None = None) -> Build:
    """Runs the whole pipeline in memory and returns every output as bytes.

    ``root`` holds the SQL; ``data_root`` holds ``data/raw`` and is the same
    folder unless a test supplies its own small raw files.
    """
    data_root = data_root or root
    result = Build()
    rules = read_rules(root)
    acting = sorted(r.id for r in rules.values() if r.effect in REMOVING + LISTING)
    if sorted(RULE_ORDER) != acting:
        raise BuildError(
            "the rule files and the accounting's list of rules differ",
            [f"rule files that act on rows: {acting}", f"listed in RULE_ORDER: {sorted(RULE_ORDER)}"],
        )

    conn = sqlite3.connect(":memory:")
    try:
        staging.load(conn, data_root / paths.RAW_DIR)
    except staging.InputError as error:
        raise BuildError("a raw file is not in the expected form", [str(error)]) from error
    run_stages(conn, root)

    # The tables that are shipped.
    _, element_rows = table(conn, "SELECT * FROM elements ORDER BY CAST(NORAD_CAT_ID AS INTEGER)")
    _, catalogue_rows = table(
        conn, f"SELECT {', '.join(CATALOGUE_HEADER)} FROM catalogue ORDER BY norad_cat_id"
    )
    _, drawn_rows = table(conn, f"SELECT {', '.join(DRAWN_HEADER)} FROM drawn ORDER BY norad_cat_id")
    _, history_rows = table(conn, f"SELECT {', '.join(HISTORY_HEADER)} FROM history ORDER BY year")
    if not history_rows:
        raise BuildError(
            "the history is empty",
            ["no payload or rocket body in the catalogue was in Earth orbit at the end of any year"],
        )
    result.snapshot["elements.csv"] = files.csv_bytes(staging.ELEMENT_COLUMNS, element_rows)
    # The same rows once more, column by column and in two files that share no column:
    # what the first picture loads, because it arrives sooner, and what follows it.
    # elements.csv stays the file to read and to check against.
    unknown = [name for name in ELEMENT_ORBIT_COLUMNS if name not in staging.ELEMENT_COLUMNS]
    if unknown:
        raise BuildError(
            "the columns of the first element file are not all columns of an element set",
            [f"not a column: {name}" for name in unknown],
        )
    for name, wanted in (
        (ELEMENT_ORBIT_FILE, True),
        (ELEMENT_OTHER_FILE, False),
    ):
        places = [
            at
            for at, column in enumerate(staging.ELEMENT_COLUMNS)
            if (column in ELEMENT_ORBIT_COLUMNS) == wanted
        ]
        result.snapshot[name] = files.columns_bytes(
            [staging.ELEMENT_COLUMNS[at] for at in places],
            ([row[at] for at in places] for row in element_rows),
        )
    result.snapshot["catalogue.csv"] = files.csv_bytes(CATALOGUE_HEADER, catalogue_rows)
    result.snapshot["drawn.csv"] = files.csv_bytes(DRAWN_HEADER, drawn_rows)
    result.snapshot["history.csv"] = files.csv_bytes(HISTORY_HEADER, history_rows)
    # The two outputs about places on the Earth: the city list and the place grid.
    try:
        places = geography.build(data_root)
    except geography.GeographyError as error:
        raise BuildError("a Natural Earth file is not in the expected form", [str(error)]) from error
    result.snapshot["cities.csv"] = places["cities.csv"]
    result.snapshot["places.json"] = places["places.json"]

    # The answers, from the shipped bytes and nothing else.
    questions = question_database(
        root, result.snapshot["catalogue.csv"], result.snapshot["elements.csv"]
    )
    answers = answer_questions(root, questions)
    questions.close()
    result.snapshot["answers.json"] = files.json_bytes(
        {"schema_version": SCHEMA_VERSION, "answers": answers}
    )

    # The accounting of the element-set rows.
    inputs = [
        {"path": path, "rows_read": rows}
        for path, rows in conn.execute(
            "SELECT path, rows_read FROM raw_files WHERE kind = 'elements' ORDER BY file_order"
        )
    ]
    rows_read = sum(item["rows_read"] for item in inputs)
    rows_kept = len(element_rows)
    removed = dict(conn.execute("SELECT rule_id, count(*) FROM rejects GROUP BY rule_id"))
    listed_rows = dict(conn.execute("SELECT rule_id, count(*) FROM reclassified GROUP BY rule_id"))
    stray = sorted(
        rule_id
        for rule_id in (*removed, *listed_rows)
        if rule_id not in rules
        or (rule_id in removed and rules[rule_id].effect not in REMOVING)
        or (rule_id in listed_rows and rules[rule_id].effect not in LISTING)
    )
    if stray:
        raise BuildError("rows are counted under a rule that has no rule file", stray)
    accounting_rules = []
    for rule_id in RULE_ORDER:
        rule = rules[rule_id]
        source = removed if rule.effect in REMOVING else listed_rows
        accounting_rules.append(
            {
                "id": rule.id,
                "rule": rule.sentence,
                "effect": rule.effect,
                "rows": source.get(rule_id, 0),
                "sql_file": rule.sql_file,
            }
        )
    rows_removed = sum(r["rows"] for r in accounting_rules if r["effect"] in REMOVING)
    unaccounted = rows_read - rows_kept - rows_removed
    if unaccounted != 0:
        raise BuildError(
            "the accounting does not balance",
            [f"rows read {rows_read}, rows kept {rows_kept}, rows removed by a rule "
             f"{rows_removed}, unaccounted {unaccounted}"],
        )
    catalogue_read = conn.execute(
        "SELECT rows_read FROM raw_files WHERE kind = 'catalogue'"
    ).fetchone()[0]
    accounting = {
        "schema_version": SCHEMA_VERSION,
        "inputs": inputs,
        "rows_read": rows_read,
        "rows_kept": rows_kept,
        "rules": accounting_rules,
        "unaccounted": unaccounted,
        "catalogue": {
            "path": f"{paths.RAW_DIR}/{staging.CATALOGUE_FILE}",
            "rows_read": catalogue_read,
            "rows_kept": len(catalogue_rows),
            "unaccounted": catalogue_read - len(catalogue_rows),
        },
    }
    result.snapshot["accounting.json"] = files.json_bytes(accounting)

    # The manifest: dates, checksums and the counts the page states.
    input_list = input_records(data_root)
    element_inputs = [r for r in input_list if not r["path"].endswith(staging.CATALOGUE_FILE)]
    catalogue_input = input_list[-1]
    oldest, newest, first_launch, last_launch, last_decay = conn.execute(
        """SELECT (SELECT min(EPOCH) FROM elements), (SELECT max(EPOCH) FROM elements),
                  min(launch_date), max(launch_date), max(decay_date) FROM catalogue"""
    ).fetchone()
    # The middle epoch: of an even number of element sets, the earlier of the middle two.
    middle = conn.execute(
        "SELECT EPOCH FROM elements ORDER BY EPOCH LIMIT 1 OFFSET ?", (max(rows_kept - 1, 0) // 2,)
    ).fetchone()
    median = middle[0] if middle else None
    retrieved = max(r["retrieved_utc"] for r in element_inputs)
    # An epoch can lie after the download: the publisher issues some element sets ahead of time.
    after_retrieval = conn.execute(
        "SELECT count(*) FROM elements WHERE substr(EPOCH, 1, 19) || 'Z' > ?", (retrieved,)
    ).fetchone()[0]

    def instant(epoch: str | None) -> str:
        """An epoch cut to whole seconds and marked as UTC; empty when there is no element set."""
        return epoch[:19] + "Z" if epoch else ""

    row_counts = {
        "elements.csv": rows_kept,
        ELEMENT_ORBIT_FILE: rows_kept,
        ELEMENT_OTHER_FILE: rows_kept,
        "catalogue.csv": len(catalogue_rows),
        "drawn.csv": len(drawn_rows),
        "history.csv": len(history_rows),
        "cities.csv": places["summary"]["cities"],
        "places.json": places["summary"]["grid"]["runs"],
        "answers.json": len(answers),
        "accounting.json": len(accounting_rules),
    }
    meta = {
        "schema_version": SCHEMA_VERSION,
        "elements_retrieved_utc": retrieved,
        "elements_first_retrieved_utc": min(r["retrieved_utc"] for r in element_inputs),
        "catalogue_retrieved_utc": catalogue_input["retrieved_utc"],
        "catalogue_dates": {
            "first_launch": first_launch,
            "last_launch": last_launch,
            "last_decay": last_decay,
        },
        "inputs": input_list,
        "geography_inputs": places["summary"]["inputs"],
        "outputs": {
            name: {
                "bytes": len(data),
                "sha256": files.sha256_bytes(data),
                "rows": row_counts[name],
            }
            for name, data in sorted(result.snapshot.items())
        },
        "counts": {
            "catalogued": len(catalogue_rows),
            "in_earth_orbit": sum(count_by_class(conn, "in_earth_orbit").values()),
            "drawn": rows_kept,
            "in_earth_orbit_by_class": count_by_class(conn, "in_earth_orbit"),
            "drawn_by_class": count_by_class(conn, "in_earth_orbit AND has_elements"),
            "not_drawn_by_class": count_by_class(conn, "in_earth_orbit AND NOT has_elements"),
        },
        "element_epochs": {
            "oldest": instant(oldest),
            "median": instant(median),
            "newest": instant(newest),
            "after_retrieval": after_retrieval,
        },
    }
    if catalogue_input.get("last_modified_utc"):
        meta["catalogue_last_modified_utc"] = catalogue_input["last_modified_utc"]
    result.snapshot["meta.json"] = files.json_bytes(meta)

    # Evidence: the rows behind the counts, and the reports of the accounting.
    _, reject_rows = table(
        conn,
        """SELECT rule_id, source_file, row_number, norad_cat_id, object_name, detail
           FROM rejects ORDER BY file_order, row_number""",
    )
    _, reclassified_rows = table(
        conn,
        f"SELECT {', '.join(RECLASSIFIED_HEADER)} FROM reclassified ORDER BY rule_id, norad_cat_id",
    )
    result.evidence["rejects.csv"] = files.csv_bytes(REJECTS_HEADER, reject_rows)
    result.evidence["reclassified.csv"] = files.csv_bytes(RECLASSIFIED_HEADER, reclassified_rows)
    result.summary = {
        "accounting": accounting,
        "meta": meta,
        "derived_rules": [
            {"id": r.id, "rule": r.sentence, "sql_file": r.sql_file}
            for r in rules.values()
            if r.effect not in REMOVING + LISTING
        ],
        "reports": {
            name: report(conn, root, name)
            for name in (
                "rejects_by_rule_and_file",
                "duplicate_ties",
                "catalogue_outside_earth_orbit",
                "catalogue_by_class",
                "working_status_and_case",
                "working_lower_case_rows",
                "operator_starlink",
            )
        },
        "history_first_and_last": [list(history_rows[0]), list(history_rows[-1])],
        "geography": places["summary"],
    }
    conn.close()
    result.evidence["accounting.json"] = files.json_bytes(accounting_report.as_json(result.summary))
    result.evidence["accounting.md"] = files.text_bytes(accounting_report.as_markdown(result.summary))
    return result


# --- writing and comparing -------------------------------------------------


def write(root: Path, built: Build) -> list[str]:
    """Writes the snapshot and the evidence into the repository. Returns what was written."""
    written = []
    for folder, outputs in ((paths.SNAPSHOT_DIR, built.snapshot), (paths.EVIDENCE_DIR, built.evidence)):
        for name, data in sorted(outputs.items()):
            files.write_bytes(root / folder / name, data)
            written.append(f"{folder}/{name}")
    return written


def write_snapshot_to(folder: Path, built: Build) -> None:
    """Writes only the snapshot files into any folder; used to compare two runs."""
    for name, data in sorted(built.snapshot.items()):
        files.write_bytes(folder / name, data)


def compare(root: Path, built: Build) -> list[str]:
    """Every way the committed snapshot and evidence differ from a fresh build."""
    problems = []
    for folder, expected in (
        (paths.SNAPSHOT_DIR, built.snapshot),
        (paths.EVIDENCE_DIR, built.evidence),
    ):
        for name, data in sorted(expected.items()):
            path = root / folder / name
            if not path.is_file():
                problems.append(f"missing: {folder}/{name}; run: python -m pipeline build")
            elif path.read_bytes() != data:
                problems.append(
                    f"differs from a fresh build: {folder}/{name}; run: python -m pipeline build"
                )
    snapshot = root / paths.SNAPSHOT_DIR
    if snapshot.is_dir():
        for path in sorted(snapshot.iterdir()):
            if path.name not in built.snapshot and path.name != ".gitkeep":
                problems.append(f"not written by the pipeline: {paths.SNAPSHOT_DIR}/{path.name}")
    return problems
