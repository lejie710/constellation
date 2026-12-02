"""Each catalogue question on a hand-made catalogue whose answer is known.

The rows are chosen so that the nearest wrong query gives another answer: a
tie, a count exactly on a boundary, an object that must not be counted.
"""

import json

import pytest

from pipeline.tests.conftest import build_from, catalogued, element, rows_of

DEBRIS = {"OBJECT_TYPE": "DEB", "OPS_STATUS_CODE": ""}
ROCKET_BODY = {"OBJECT_TYPE": "R/B", "OPS_STATUS_CODE": ""}


def answer(built, question: str) -> list[dict]:
    """The rows of one answer, each as a mapping from column name to value."""
    answers = {a["id"]: a for a in json.loads(built.snapshot["answers.json"])["answers"]}
    found = answers[question]
    return [dict(zip(found["columns"], row)) for row in found["rows"]]


def test_objects_by_kind_counts_what_is_in_earth_orbit_and_what_is_drawn(tmp_path):
    built = build_from(
        tmp_path,
        catalogue=[
            catalogued(1),
            catalogued(2),
            catalogued(3, **DEBRIS),
            catalogued(4, **DEBRIS),
            catalogued(5, **DEBRIS),
            catalogued(6, **ROCKET_BODY),
            catalogued(7, **ROCKET_BODY, DECAY_DATE="2024-01-01"),  # not in Earth orbit
        ],
        active=[element(1)],
        debris_search=[element(3), element(4)],
    )
    assert answer(built, "objects_by_kind") == [
        {"object_class": "debris", "in_earth_orbit": 3, "drawn": 2},
        {"object_class": "payload_working", "in_earth_orbit": 2, "drawn": 1},
        {"object_class": "rocket_body", "in_earth_orbit": 1, "drawn": 0},
    ]


def test_starlink_share_counts_working_satellites_drawn_and_catalogued(tmp_path):
    built = build_from(
        tmp_path,
        catalogue=[
            catalogued(1, OBJECT_NAME="STARLINK-1"),
            catalogued(2, OBJECT_NAME="STARLINK-2"),  # working, no element set
            catalogued(3, OBJECT_NAME="OTHER"),
            catalogued(4, OBJECT_NAME="STARLINK-4", OPS_STATUS_CODE="-"),  # drawn, not working
            catalogued(5, OBJECT_NAME="STARLINK-5", DECAY_DATE="2025-01-01"),
        ],
        active=[element(1), element(3), element(4)],
    )
    assert answer(built, "starlink_share") == [
        {"starlink_drawn": 1, "working_drawn": 2, "starlink_catalogued": 2, "working_catalogued": 3}
    ]


def test_working_launched_since_is_the_latest_year_that_reaches_exactly_half(tmp_path):
    years = {1: 2018, 2: 2018, 3: 2018, 4: 2019, 5: 2020, 6: 2020}
    built = build_from(
        tmp_path,
        catalogue=[
            *(catalogued(n, LAUNCH_DATE=f"{year}-06-01") for n, year in years.items()),
            catalogued(7, LAUNCH_DATE="2021-01-01"),  # working, no element set
            catalogued(8, LAUNCH_DATE="2021-01-01", OPS_STATUS_CODE="-"),  # drawn, not working
        ],
        active=[*(element(n) for n in years), element(8)],
    )
    # Six drawn and working. Since 2020: two, a third. Since 2019: three, exactly half.
    assert answer(built, "working_launched_since") == [
        {"since_year": 2019, "launched_since": 3, "working_drawn": 6}
    ]


def test_junk_share_leaves_out_payloads_with_no_status_recorded(tmp_path):
    built = build_from(
        tmp_path,
        catalogue=[
            catalogued(1),
            catalogued(2, OPS_STATUS_CODE="-"),
            catalogued(3, OPS_STATUS_CODE=""),
            catalogued(4, **DEBRIS),
            catalogued(5, **DEBRIS),
            catalogued(6, **ROCKET_BODY),
            catalogued(7, OBJECT_TYPE="UNK", OPS_STATUS_CODE=""),
            catalogued(8, **DEBRIS, DECAY_DATE="2020-01-01"),
        ],
    )
    assert answer(built, "junk_share") == [
        {"debris": 2, "rocket_bodies": 1, "not_working": 1, "junk": 4, "in_earth_orbit": 7}
    ]


def test_largest_debris_cloud_takes_the_most_pieces_and_then_the_first_name(tmp_path):
    def piece(number, name, launched, **more):
        return catalogued(number, OBJECT_NAME=name, LAUNCH_DATE=launched, **DEBRIS, **more)

    built = build_from(
        tmp_path,
        catalogue=[
            piece(1, "B DEB", "1999-01-01"),
            piece(2, "B DEB", "1999-01-01"),
            piece(3, "A DEB", "1999-01-01"),
            piece(4, "A DEB", "1999-01-01"),
            piece(5, "A DEB", "2007-01-11"),  # the same name from another launch
            piece(6, "C DEB", "1999-01-01"),
            *(piece(n, "Z DEB", "1980-01-01", DECAY_DATE="1990-01-01") for n in range(7, 12)),
            catalogued(12, OBJECT_NAME="A DEB", LAUNCH_DATE="1999-01-01"),  # a payload of that name
        ],
    )
    assert answer(built, "largest_debris_cloud") == [
        {
            "object_name": "A DEB",
            "launch_date": "1999-01-01",
            "pieces_in_orbit": 2,
            "all_debris_in_orbit": 6,
        }
    ]


@pytest.mark.parametrize(
    ("last_launch", "last_decay", "counted_to", "full_years"),
    [
        ("2026-03-16", "2026-03-10", "2026-03-16", 67),  # the day before the anniversary
        ("2026-03-17", "2026-03-10", "2026-03-17", 68),  # the anniversary itself
        ("2026-03-10", "2026-03-17", "2026-03-17", 68),  # the last day is a decay date
    ],
)
def test_oldest_in_orbit_counts_full_years_to_the_last_day_in_the_catalogue(
    tmp_path, last_launch, last_decay, counted_to, full_years
):
    built = build_from(
        tmp_path,
        catalogue=[
            catalogued(3, LAUNCH_DATE="1957-10-04", DECAY_DATE="1958-01-04"),  # older, came down
            catalogued(9, OBJECT_NAME="LATER NUMBER", LAUNCH_DATE="1958-03-17"),
            catalogued(5, OBJECT_NAME="OLDEST", LAUNCH_DATE="1958-03-17", **ROCKET_BODY),
            catalogued(20, LAUNCH_DATE=last_launch),
            catalogued(21, LAUNCH_DATE="2020-01-01", DECAY_DATE=last_decay),
        ],
    )
    assert answer(built, "oldest_in_orbit") == [
        {
            "object_name": "OLDEST",
            "norad_cat_id": 5,
            "object_class": "rocket_body",
            "launch_date": "1958-03-17",
            "full_years_up": full_years,
            "counted_to": counted_to,
        }
    ]


def test_this_year_up_and_down_counts_the_last_year_to_the_last_day(tmp_path):
    built = build_from(
        tmp_path,
        catalogue=[
            catalogued(1, LAUNCH_DATE="2026-01-05"),
            catalogued(2, LAUNCH_DATE="2026-11-29", **DEBRIS),
            catalogued(3, LAUNCH_DATE="2025-12-31"),
            catalogued(4, LAUNCH_DATE="2001-01-01", DECAY_DATE="2026-01-01"),
            catalogued(5, LAUNCH_DATE="2001-01-01", DECAY_DATE="2026-11-30"),  # after the last launch
            catalogued(6, LAUNCH_DATE="2026-02-02", DECAY_DATE="2026-02-03"),
            catalogued(7, LAUNCH_DATE="2001-01-01", DECAY_DATE="2025-12-31"),
        ],
    )
    assert answer(built, "this_year_up_and_down") == [
        {"year": 2026, "went_up": 3, "came_down": 3, "counted_to": "2026-11-30"}
    ]


def test_the_questions_and_the_history_end_on_the_same_day(real_build):
    last_history_day = rows_of(real_build.snapshot["history.csv"])[-1]["through_date"]
    assert answer(real_build, "oldest_in_orbit")[0]["counted_to"] == last_history_day
    assert answer(real_build, "this_year_up_and_down")[0]["counted_to"] == last_history_day
