"""Each catalogue question on a hand-made catalogue whose answer is known.

The rows are chosen so that the nearest wrong query gives another answer: a
tie, a count exactly on a boundary, an object that must not be counted.
"""

import json

import pytest

from pipeline import files, paths, snapshot
from pipeline.tests.conftest import REPO_ROOT, build_from, catalogued, element, rows_of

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


# --- the objects an answer is about, and the column that follows the picture ------


def database(built):
    """The question database, filled from a build's shipped files as a browser fills its own."""
    return snapshot.question_database(
        REPO_ROOT, built.snapshot["catalogue.csv"], built.snapshot["elements.csv"]
    )


def sql(folder: str, name: str) -> str:
    return snapshot.read_sql(REPO_ROOT / paths.SQL_DIR / folder / f"{name}.sql")


def lit(conn, question: str) -> list[int]:
    return [row[0] for row in conn.execute(sql("lights", question))]


def test_drawn_starts_equal_to_has_elements_and_follows_what_is_cleared(tmp_path):
    built = build_from(
        tmp_path,
        catalogue=[
            catalogued(1, OBJECT_NAME="STARLINK-1"),
            catalogued(2, OBJECT_NAME="STARLINK-2"),
            catalogued(3, OBJECT_NAME="OTHER"),
            catalogued(4, OBJECT_NAME="STARLINK-4"),  # working, no element set
        ],
        active=[element(1), element(2), element(3)],
    )
    conn = database(built)
    rows = conn.execute("SELECT norad_cat_id, has_elements, drawn FROM catalogue").fetchall()
    assert rows == [(1, 1, 1), (2, 1, 1), (3, 1, 1), (4, 0, 0)]
    share = "SELECT starlink_drawn, working_drawn FROM (" + sql("questions", "starlink_share") + ")"
    assert conn.execute(share).fetchone() == (2, 3)

    # The picture could not place object 2 this second: the question counts what is drawn.
    conn.execute(sql("drawn", "clear"), (2,))
    assert conn.execute(share).fetchone() == (1, 2)
    assert lit(conn, "starlink_share") == [1]

    # The next second it is placed again.
    conn.execute(sql("drawn", "reset"))
    assert conn.execute(share).fetchone() == (2, 3)
    assert lit(conn, "starlink_share") == [1, 2]
    conn.close()


def test_the_lit_objects_of_the_story_questions_are_the_ones_their_answers_count(tmp_path):
    years = {1: 2018, 2: 2018, 3: 2018, 4: 2019, 5: 2020, 6: 2020}
    built = build_from(
        tmp_path,
        catalogue=[
            *(catalogued(n, LAUNCH_DATE=f"{year}-06-01") for n, year in years.items()),
            catalogued(7, LAUNCH_DATE="2021-01-01"),  # working, no element set
            catalogued(8, LAUNCH_DATE="2021-01-01", OPS_STATUS_CODE="-"),  # drawn, not working
            catalogued(9, LAUNCH_DATE="2001-01-01", **DEBRIS),
            catalogued(10, LAUNCH_DATE="2001-01-01", **ROCKET_BODY),
            catalogued(11, LAUNCH_DATE="2001-01-01", **DEBRIS, DECAY_DATE="2020-01-01"),
            catalogued(12, LAUNCH_DATE="2001-01-01", OPS_STATUS_CODE=""),  # no status: not junk
        ],
        active=[*(element(n) for n in years), element(8)],
    )
    conn = database(built)
    # Since 2019: exactly half of the six working satellites drawn.
    assert lit(conn, "working_launched_since") == [4, 5, 6]
    # Junk in Earth orbit, drawn or not; the piece that came down is not there.
    assert lit(conn, "junk_share") == [8, 9, 10]
    conn.close()


def test_the_lit_objects_of_the_further_questions(tmp_path):
    def piece(number, name, launched, **more):
        return catalogued(number, OBJECT_NAME=name, LAUNCH_DATE=launched, **DEBRIS, **more)

    built = build_from(
        tmp_path,
        catalogue=[
            catalogued(1, OBJECT_NAME="OLD ONE", LAUNCH_DATE="1958-03-17"),
            catalogued(2, LAUNCH_DATE="1957-10-04", DECAY_DATE="1958-01-04"),  # older, came down
            piece(3, "B DEB", "1999-01-01"),
            piece(4, "B DEB", "1999-01-01"),
            piece(5, "A DEB", "1999-01-01"),
            piece(6, "A DEB", "1999-01-01"),
            piece(7, "A DEB", "2007-01-11"),  # the same name from another launch
            catalogued(8, OBJECT_NAME="A DEB", LAUNCH_DATE="1999-01-01"),  # a payload of that name
            catalogued(9, LAUNCH_DATE="2026-01-05"),
            catalogued(10, LAUNCH_DATE="2026-02-02", DECAY_DATE="2026-02-03"),  # up and down again
            catalogued(11, LAUNCH_DATE="2025-12-31"),
            piece(12, "C DEB", "2026-11-29"),
        ],
    )
    conn = database(built)
    assert lit(conn, "largest_debris_cloud") == [5, 6]
    assert lit(conn, "oldest_in_orbit") == [1]
    assert lit(conn, "this_year_up_and_down") == [9, 12]
    conn.close()


def test_the_answers_file_says_how_many_objects_each_answer_is_about(real_build):
    answers = {a["id"]: a for a in json.loads(real_build.snapshot["answers.json"])["answers"]}
    conn = database(real_build)
    with_elements = {
        row[0] for row in conn.execute("SELECT norad_cat_id FROM catalogue WHERE has_elements = 1")
    }
    lights = sorted(path.stem for path in snapshot.sql_files(REPO_ROOT, "lights"))
    assert lights == sorted(name for name, found in answers.items() if "lights" in found)
    assert len(lights) == 6
    for name in lights:
        numbers = lit(conn, name)
        recorded = answers[name]["lights"]
        assert recorded["objects"] == len(numbers)
        assert recorded["with_elements"] == sum(1 for n in numbers if n in with_elements)
        assert recorded["numbers_sha256"] == files.sha256_bytes(
            "".join(f"{n}\n" for n in numbers).encode("utf-8")
        )
        assert recorded["sql_sha256"] == files.sha256_bytes(sql("lights", name).encode("utf-8"))
    conn.close()

    # Each answer's objects are as many as its own row says.
    def row(name):
        return dict(zip(answers[name]["columns"], answers[name]["rows"][0]))

    assert answers["starlink_share"]["lights"]["objects"] == row("starlink_share")["starlink_drawn"]
    assert (
        answers["working_launched_since"]["lights"]["objects"]
        == row("working_launched_since")["launched_since"]
    )
    assert answers["junk_share"]["lights"]["objects"] == row("junk_share")["junk"]
    assert (
        answers["largest_debris_cloud"]["lights"]["objects"]
        == row("largest_debris_cloud")["pieces_in_orbit"]
    )
    assert answers["oldest_in_orbit"]["lights"]["objects"] == 1


def test_a_lights_file_is_one_select_of_catalogue_numbers():
    for folder in ("lights",):
        for path in snapshot.sql_files(REPO_ROOT, folder):
            text = snapshot.read_sql(path)
            statement = "\n".join(line for line in text.splitlines() if not line.startswith("--"))
            assert ";" not in statement, path.name
            assert statement.lstrip().upper().startswith(("SELECT", "WITH")), path.name
            assert text.startswith("-- "), path.name
