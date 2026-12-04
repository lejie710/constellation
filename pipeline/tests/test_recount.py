"""The pipeline's outputs against a second count that does not use the pipeline.

``recount.py`` reads the raw CSV files in plain Python. Every table the build
writes and every answer must equal what it counts, for whatever raw files are
in ``data/raw``: after a data refresh nothing is edited here.
"""

import json

import pytest

from pipeline import paths
from pipeline.tests import recount
from pipeline.tests.conftest import REPO_ROOT, build_from, catalogued, element, rows_of


def table_rows(data: bytes) -> list[list[str]]:
    return [list(row.values()) for row in rows_of(data)]


def compare(built, counted) -> None:
    accounting = built.summary["accounting"]
    assert [i["rows_read"] for i in accounting["inputs"]] == counted["rows_per_file"]
    assert table_rows(built.snapshot["elements.csv"]) == counted["elements"]
    assert table_rows(built.snapshot["catalogue.csv"]) == counted["catalogue"]
    assert table_rows(built.snapshot["drawn.csv"]) == counted["drawn"]
    assert table_rows(built.snapshot["history.csv"]) == counted["history"]

    rejects = sorted(
        (row["rule_id"], row["source_file"].rsplit("/", 1)[1], int(row["row_number"]))
        for row in rows_of(built.evidence["rejects.csv"])
    )
    assert rejects == counted["rejects"]
    removed = {
        rule["id"]: rule["rows"]
        for rule in accounting["rules"]
        if rule["effect"] in ("dropped", "merged")
    }
    assert sum(removed.values()) == len(counted["rejects"])
    for rule_id, rows in removed.items():
        assert rows == sum(rule == rule_id for rule, _, _ in counted["rejects"]), rule_id
    assert sum(counted["rows_per_file"]) == len(counted["elements"]) + len(counted["rejects"])

    reclassified = sorted(
        (row["rule_id"], int(row["norad_cat_id"]), row["suggested"])
        for row in rows_of(built.evidence["reclassified.csv"])
    )
    assert reclassified == counted["reclassified"]

    counts = built.summary["meta"]["counts"]
    for name in ("in_earth_orbit_by_class", "drawn_by_class"):
        assert {kind: n for kind, n in counts[name].items() if n} == counted[name], name

    answers = {a["id"]: a["rows"] for a in json.loads(built.snapshot["answers.json"])["answers"]}
    assert sorted(answers) == sorted(counted["answers"])
    for question, rows in counted["answers"].items():
        assert answers[question] == rows, question


def test_the_real_files_recounted_without_the_pipeline_give_every_table_and_answer(real_build):
    compare(real_build, recount.recount(REPO_ROOT / paths.RAW_DIR))


def test_hand_made_rows_that_touch_every_rule_recount_the_same(tmp_path):
    contents = dict(
        catalogue=[
            catalogued(1, OBJECT_NAME="STARLINK-1", LAUNCH_DATE="2019-05-24"),
            catalogued(2, OBJECT_TYPE="DEB", OPS_STATUS_CODE="", OBJECT_NAME="A DEB"),
            catalogued(3, DECAY_DATE="2024-01-01"),
            catalogued(4, ORBIT_CENTER="48274", ORBIT_TYPE="DOC"),
            catalogued(5, ORBIT_CENTER="SU"),
            catalogued(6, OBJECT_TYPE="R/B", OPS_STATUS_CODE="", LAUNCH_DATE="1999-12-31"),
            catalogued(7, OPS_STATUS_CODE="-", OBJECT_NAME="OLD & R/B", LAUNCH_DATE="1970-02-03"),
            catalogued(8, OPS_STATUS_CODE="p", LAUNCH_DATE="2024-03-03"),
            catalogued(9, OBJECT_TYPE="DEB", OPS_STATUS_CODE="", OBJECT_NAME="A DEB"),
        ],
        active=[
            element(1, OBJECT_NAME="STARLINK-1"),
            element(3),
            element(4),
            element(5),
            element(1, MEAN_MOTION="fast"),
            element(7, OBJECT_NAME="OLD & R/B"),
            element(8, EPOCH="2026-02-30T00:00:00.000000"),
        ],
        debris_search=[element(2, OBJECT_NAME="A DEB"), element(77)],
        rocket_body_search=[
            element(6),
            element(2, OBJECT_NAME="A DEB", EPOCH="2026-12-01T00:00:00.000000"),
            element(6),
            element(7, OBJECT_NAME="OLD & R/B"),
        ],
    )
    built = build_from(tmp_path, **contents)
    counted = recount.recount(tmp_path / paths.RAW_DIR)
    compare(built, counted)
    assert {rule for rule, _, _ in counted["rejects"]} == {
        "unreadable", "duplicate", "not_in_catalogue", "decayed", "docked", "not_in_earth_orbit",
    }  # fmt: skip
    assert {rule for rule, _, _ in counted["reclassified"]} == {
        "name_suggests_other_type", "active_group_not_working",
    }  # fmt: skip


@pytest.mark.parametrize(
    "text",
    [".", "1.2.3", "--", "E", "+-.eE", "1e", "e5", "", " 1", "1 ", "0x10", "1,5", "nan", "inf"],
)
def test_the_recount_and_the_pipeline_refuse_the_same_text_as_a_number(tmp_path, text):
    built = build_from(tmp_path, catalogue=[catalogued(1)], active=[element(1, BSTAR=text)])
    counted = recount.recount(tmp_path / paths.RAW_DIR)
    assert counted["rejects"] == [("unreadable", "gp_active.csv", 1)]
    compare(built, counted)


@pytest.mark.parametrize(
    "text", ["0", "15.5", ".0001", "5.", "-.1E-3", "+1e5", "1E+05", "-0.0", "00012.340"]
)
def test_the_recount_and_the_pipeline_accept_the_same_text_as_a_number(tmp_path, text):
    built = build_from(tmp_path, catalogue=[catalogued(1)], active=[element(1, BSTAR=text)])
    counted = recount.recount(tmp_path / paths.RAW_DIR)
    assert counted["rejects"] == []
    compare(built, counted)
