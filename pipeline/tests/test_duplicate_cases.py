"""The duplicate rule on the cases the page's statement of the same rule is tested on.

``fixtures/duplicate_cases.json`` is read here and by ``src/core/refresh.test.ts``.
The page applies the rule to element sets a browser fetched; the pipeline applies it
when the snapshot is built. Both must keep the same copy of every object, so both are
held to one list of cases, and a change of the rule on one side fails on the other.
"""

import json
from pathlib import Path

import pytest

from pipeline.tests.conftest import build_from, catalogued, element, rows_of

CASES = json.loads(
    (Path(__file__).parent / "fixtures" / "duplicate_cases.json").read_text(encoding="utf-8")
)["cases"]
FILES = ("active", "debris_search", "rocket_body_search")


@pytest.mark.parametrize("case", CASES, ids=[case["name"] for case in CASES])
def test_the_rule_keeps_the_copy_the_shared_case_names(tmp_path, case):
    numbers = sorted({row["number"] for name in FILES for row in case[name]})
    built = build_from(
        tmp_path,
        catalogue=[catalogued(number) for number in numbers],
        **{
            name: [
                element(row["number"], EPOCH=row["epoch"], MEAN_ANOMALY=row["mark"])
                for row in case[name]
            ]
            for name in FILES
        },
    )
    kept = {
        row["NORAD_CAT_ID"]: row["MEAN_ANOMALY"] for row in rows_of(built.snapshot["elements.csv"])
    }
    assert kept == case["kept"]
    rule = next(r for r in built.summary["accounting"]["rules"] if r["id"] == "duplicate")
    assert rule["rows"] == case["merged"]
