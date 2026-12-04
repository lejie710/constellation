"""The outputs as a whole: the accounting balances, the bytes repeat, the answers hold."""

import csv
import io
import json
import shutil

from pipeline import files, paths, snapshot, staging
from pipeline.tests.conftest import REPO_ROOT, build_from, catalogued, element, rows_of


def mixed(folder):
    """A small build in which every removing rule has at least one row."""
    return build_from(
        folder,
        catalogue=[
            catalogued(1),
            catalogued(2, OBJECT_TYPE="DEB", OPS_STATUS_CODE=""),
            catalogued(3, DECAY_DATE="2024-01-01"),
            catalogued(4, ORBIT_CENTER="48274", ORBIT_TYPE="DOC"),
            catalogued(5, ORBIT_CENTER="SU"),
            catalogued(6, OBJECT_TYPE="R/B", OPS_STATUS_CODE=""),
        ],
        active=[element(1), element(3), element(4), element(5), element(1, MEAN_MOTION="fast")],
        debris_search=[element(2), element(77)],
        rocket_body_search=[element(6), element(2), element(6)],
    )


# --- the accounting ------------------------------------------------------------


def test_rows_read_equal_rows_kept_plus_rows_removed_with_none_unaccounted(tmp_path):
    accounting = mixed(tmp_path).summary["accounting"]
    removed = {r["id"]: r["rows"] for r in accounting["rules"] if r["effect"] in ("dropped", "merged")}
    assert accounting["rows_read"] == 10
    assert accounting["rows_kept"] == 3
    assert removed == {
        "unreadable": 1,
        "duplicate": 2,
        "not_in_catalogue": 1,
        "decayed": 1,
        "docked": 1,
        "not_in_earth_orbit": 1,
    }
    assert accounting["rows_read"] == accounting["rows_kept"] + sum(removed.values())
    assert accounting["unaccounted"] == 0
    assert [i["rows_read"] for i in accounting["inputs"]] == [5, 2, 3]


def test_every_removed_row_is_listed_once_under_one_rule(tmp_path):
    built = mixed(tmp_path)
    listed = rows_of(built.evidence["rejects.csv"])
    keys = [(row["source_file"], row["row_number"]) for row in listed]
    assert len(keys) == len(set(keys)) == 7
    counted = {r["id"]: r["rows"] for r in built.summary["accounting"]["rules"]}
    for rule_id in {row["rule_id"] for row in listed}:
        assert sum(row["rule_id"] == rule_id for row in listed) == counted[rule_id]


def test_every_catalogue_row_reaches_the_catalogue_table(tmp_path):
    built = mixed(tmp_path)
    catalogue = built.summary["accounting"]["catalogue"]
    assert (catalogue["rows_read"], catalogue["rows_kept"], catalogue["unaccounted"]) == (6, 6, 0)
    assert len(rows_of(built.snapshot["catalogue.csv"])) == 6


def test_the_real_accounting_balances(real_build):
    accounting = real_build.summary["accounting"]
    removed = sum(r["rows"] for r in accounting["rules"] if r["effect"] in ("dropped", "merged"))
    assert accounting["rows_read"] == sum(i["rows_read"] for i in accounting["inputs"])
    assert accounting["rows_read"] == accounting["rows_kept"] + removed
    assert accounting["unaccounted"] == 0
    assert accounting["rows_kept"] == len(rows_of(real_build.snapshot["elements.csv"]))
    assert len(rows_of(real_build.evidence["rejects.csv"])) == removed


def test_every_rule_that_acts_on_rows_is_in_the_accounting_with_its_own_sentence():
    rules = snapshot.read_rules(REPO_ROOT)
    acting = {r.id for r in rules.values() if r.effect in snapshot.REMOVING + snapshot.LISTING}
    assert acting == set(snapshot.RULE_ORDER)
    assert {r.effect for r in rules.values()} <= {"dropped", "merged", "reclassified", "noted", "derives"}
    assert all(len(r.sentence) > 20 for r in rules.values())


# --- the figures of the real files ----------------------------------------------
# The figures themselves are checked in test_recount.py, by a second count.


def test_drawn_and_not_drawn_add_up_to_what_is_in_earth_orbit_for_every_kind(real_build):
    counts = real_build.summary["meta"]["counts"]
    for kind in snapshot.OBJECT_CLASSES:
        assert (
            counts["drawn_by_class"][kind] + counts["not_drawn_by_class"][kind]
            == counts["in_earth_orbit_by_class"][kind]
        )
    assert sum(counts["drawn_by_class"].values()) == counts["drawn"]
    assert sum(counts["in_earth_orbit_by_class"].values()) == counts["in_earth_orbit"]


# --- bytes ------------------------------------------------------------------------


def test_two_builds_of_the_same_files_give_the_same_bytes(tmp_path):
    first = mixed(tmp_path / "a")
    second = mixed(tmp_path / "b")
    assert first.snapshot == second.snapshot
    assert first.evidence == second.evidence


def test_two_builds_of_the_real_files_give_the_same_bytes(real_build):
    again = snapshot.build(REPO_ROOT)
    assert {n: files.sha256_bytes(d) for n, d in again.snapshot.items()} == {
        n: files.sha256_bytes(d) for n, d in real_build.snapshot.items()
    }
    assert again.evidence == real_build.evidence


def test_every_output_is_utf8_with_line_feeds_and_one_final_newline(real_build):
    for name, data in {**real_build.snapshot, **real_build.evidence}.items():
        assert b"\r" not in data, name
        assert data.endswith(b"\n") and not data.endswith(b"\n\n"), name
        assert not data.startswith(b"\xef\xbb\xbf"), name
        data.decode("utf-8")


def test_the_snapshot_is_the_agreed_files_and_the_manifest_lists_the_others(real_build):
    assert sorted(real_build.snapshot) == [
        "accounting.json", "answers.json", "catalogue.csv", "cities.csv", "drawn.csv",
        "elements.csv", "elements.orbit.txt", "elements.other.txt", "history.csv", "meta.json",
        "places.json",
    ]
    meta = json.loads(real_build.snapshot["meta.json"])
    assert sorted(meta["outputs"]) == sorted(set(real_build.snapshot) - {"meta.json"})
    for name, entry in meta["outputs"].items():
        assert entry["sha256"] == files.sha256_bytes(real_build.snapshot[name])
        assert entry["bytes"] == len(real_build.snapshot[name])
    for entry in meta["inputs"]:
        assert entry["sha256"] == files.sha256_file(REPO_ROOT / entry["path"])


def test_the_elements_file_keeps_the_publishers_header_and_text(real_build):
    rows = csv.reader(io.StringIO(real_build.snapshot["elements.csv"].decode("utf-8"), newline=""))
    assert tuple(next(rows)) == staging.ELEMENT_COLUMNS
    numbers = [int(row[11]) for row in rows]
    assert numbers == sorted(set(numbers))
    published = set()
    for name in staging.ELEMENT_FILES:
        text = (REPO_ROOT / paths.RAW_DIR / name).read_bytes().decode("utf-8")
        published.update(text.split("\r\n")[1:])
    kept = real_build.snapshot["elements.csv"].decode("utf-8").split("\n")[1:-1]
    assert all(line in published for line in kept)


def test_a_changed_snapshot_file_is_reported_by_the_comparison(tmp_path, real_build):
    root = tmp_path / "copy"
    for folder, outputs in (
        (paths.SNAPSHOT_DIR, real_build.snapshot),
        (paths.EVIDENCE_DIR, real_build.evidence),
    ):
        for name, data in outputs.items():
            files.write_bytes(root / folder / name, data)
    assert snapshot.compare(root, real_build) == []
    target = root / paths.SNAPSHOT_DIR / "history.csv"
    target.write_bytes(target.read_bytes().replace(b"1957", b"1956", 1))
    (root / paths.SNAPSHOT_DIR / "extra.txt").write_bytes(b"x\n")
    (root / paths.EVIDENCE_DIR / "rejects.csv").unlink()
    problems = snapshot.compare(root, real_build)
    assert len(problems) == 3
    assert any("history.csv" in p and "differs" in p for p in problems)
    assert any("extra.txt" in p for p in problems)
    assert any("rejects.csv" in p and "missing" in p for p in problems)
    shutil.rmtree(root)


# --- the questions -----------------------------------------------------------------


def test_a_question_is_one_select_over_the_two_shipped_tables():
    questions = snapshot.sql_files(REPO_ROOT, "questions")
    assert len(questions) >= 5
    for path in questions:
        text = snapshot.read_sql(path)
        statement = "\n".join(line for line in text.splitlines() if not line.startswith("--"))
        assert ";" not in statement, path.name
        assert statement.lstrip().upper().startswith(("SELECT", "WITH")), path.name
        assert text.startswith("-- "), path.name


def test_the_answers_come_from_the_shipped_files_and_match_the_counts(real_build):
    answers = {a["id"]: a for a in json.loads(real_build.snapshot["answers.json"])["answers"]}
    assert sorted(answers) == sorted(p.stem for p in snapshot.sql_files(REPO_ROOT, "questions"))
    counts = real_build.summary["meta"]["counts"]

    by_kind = {row[0]: (row[1], row[2]) for row in answers["objects_by_kind"]["rows"]}
    assert by_kind == {
        kind: (counts["in_earth_orbit_by_class"][kind], counts["drawn_by_class"][kind])
        for kind in snapshot.OBJECT_CLASSES
    }

    junk = dict(zip(answers["junk_share"]["columns"], answers["junk_share"]["rows"][0]))
    by_class = counts["in_earth_orbit_by_class"]
    assert junk["junk"] == by_class["debris"] + by_class["rocket_body"] + by_class["payload_not_working"]
    assert junk["in_earth_orbit"] == counts["in_earth_orbit"]

    share = dict(zip(answers["starlink_share"]["columns"], answers["starlink_share"]["rows"][0]))
    assert share["working_catalogued"] == by_class["payload_working"]
    assert share["working_drawn"] == counts["drawn_by_class"]["payload_working"]
    assert 0 < share["starlink_drawn"] <= share["starlink_catalogued"] <= share["working_catalogued"]

    for answer in answers.values():
        text = snapshot.read_sql(REPO_ROOT / paths.SQL_DIR / "questions" / f"{answer['id']}.sql")
        assert answer["sql_sha256"] == files.sha256_bytes(text.encode("utf-8"))
        assert all(not isinstance(value, float) for row in answer["rows"] for value in row)


def test_the_question_database_has_the_columns_of_the_shipped_files(real_build):
    conn = snapshot.question_database(
        REPO_ROOT, real_build.snapshot["catalogue.csv"], real_build.snapshot["elements.csv"]
    )
    catalogue = [row[1] for row in conn.execute("PRAGMA table_info(catalogue)")]
    elements = [row[1] for row in conn.execute("PRAGMA table_info(elements)")]
    # The file's columns, then the one column that follows the picture.
    assert tuple(catalogue) == (*snapshot.CATALOGUE_HEADER, "drawn")
    assert conn.execute("SELECT count(*) FROM catalogue WHERE drawn <> has_elements").fetchone() == (0,)
    assert tuple(elements) == staging.ELEMENT_COLUMNS
    assert conn.execute("SELECT count(*) FROM catalogue WHERE decay_date IS NULL").fetchone() == (0,)
    conn.close()


def test_the_drawn_file_describes_the_elements_file_row_for_row(real_build):
    elements = rows_of(real_build.snapshot["elements.csv"])
    drawn = rows_of(real_build.snapshot["drawn.csv"])
    assert [row["NORAD_CAT_ID"] for row in elements] == [row["norad_cat_id"] for row in drawn]
    catalogue = {row["norad_cat_id"]: row for row in rows_of(real_build.snapshot["catalogue.csv"])}
    for row in drawn:
        source = catalogue[row["norad_cat_id"]]
        assert source["has_elements"] == "1" and source["in_earth_orbit"] == "1"
        assert (row["object_class"], row["operator"], row["launch_year"]) == (
            source["object_class"], source["operator"], source["launch_year"],
        )
        assert row["object_class"] in snapshot.OBJECT_CLASSES


def columns_of(data: bytes) -> dict[str, list[str]]:
    """A column-by-column file as its columns, by name."""
    lines = data.decode("utf-8").split("\n")
    assert lines[-1] == ""
    names = lines[0].split(",")
    columns = [line.split(files.UNIT_SEPARATOR) for line in lines[1:-1]]
    assert len(columns) == len(names)
    return dict(zip(names, columns, strict=True))


def test_the_two_element_files_together_are_the_rows_of_the_csv(real_build):
    """The two column-by-column files share no column, and the CSV is rebuilt from them."""
    orbit = columns_of(real_build.snapshot[snapshot.ELEMENT_ORBIT_FILE])
    other = columns_of(real_build.snapshot[snapshot.ELEMENT_OTHER_FILE])
    assert tuple(orbit) == tuple(
        name for name in staging.ELEMENT_COLUMNS if name in snapshot.ELEMENT_ORBIT_COLUMNS
    )
    assert tuple(other) == tuple(
        name for name in staging.ELEMENT_COLUMNS if name not in snapshot.ELEMENT_ORBIT_COLUMNS
    )
    assert set(orbit).isdisjoint(other)
    together = {**orbit, **other}
    assert {len(column) for column in together.values()} == {len(orbit["NORAD_CAT_ID"])}
    rebuilt = files.csv_bytes(
        staging.ELEMENT_COLUMNS, zip(*(together[name] for name in staging.ELEMENT_COLUMNS))
    )
    assert rebuilt == real_build.snapshot["elements.csv"]
    meta = json.loads(real_build.snapshot["meta.json"])
    assert (
        meta["outputs"][snapshot.ELEMENT_ORBIT_FILE]["rows"]
        == meta["outputs"][snapshot.ELEMENT_OTHER_FILE]["rows"]
        == meta["outputs"]["elements.csv"]["rows"]
        == len(orbit["NORAD_CAT_ID"])
    )


def test_the_first_element_file_holds_what_an_orbit_is_computed_from(real_build):
    """The columns the first picture waits for are the ones the orbit model reads, and no name."""
    assert set(snapshot.ELEMENT_ORBIT_COLUMNS) <= set(staging.ELEMENT_COLUMNS)
    assert len(set(snapshot.ELEMENT_ORBIT_COLUMNS)) == len(snapshot.ELEMENT_ORBIT_COLUMNS)
    orbit = columns_of(real_build.snapshot[snapshot.ELEMENT_ORBIT_FILE])
    for name in (
        "NORAD_CAT_ID", "EPOCH", "MEAN_MOTION", "ECCENTRICITY", "INCLINATION", "RA_OF_ASC_NODE",
        "ARG_OF_PERICENTER", "MEAN_ANOMALY", "BSTAR", "MEAN_MOTION_DOT", "MEAN_MOTION_DDOT",
        "EPHEMERIS_TYPE",
    ):
        assert name in orbit, name
    assert "OBJECT_NAME" not in orbit
