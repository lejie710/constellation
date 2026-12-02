"""Each rule of the pipeline, on a few hand-made rows that include the awkward ones."""

import pytest

from pipeline import snapshot
from pipeline.tests.conftest import (
    build_from,
    by_number,
    catalogued,
    element,
    rows_of,
    working_database,
)


def rejects(built: snapshot.Build) -> dict[tuple[str, str], dict[str, str]]:
    """Rejected rows by (last part of the file name, catalogue number)."""
    return {
        (row["source_file"].rsplit("/", 1)[1], row["norad_cat_id"]): row
        for row in rows_of(built.evidence["rejects.csv"])
    }


def kept_numbers(built: snapshot.Build) -> list[str]:
    return [row["NORAD_CAT_ID"] for row in rows_of(built.snapshot["elements.csv"])]


# --- what an object is -------------------------------------------------------


@pytest.mark.parametrize("status", ["+", "P", "B", "S", "X", "p", "x"])
def test_a_payload_with_a_working_status_in_either_case_is_working(tmp_path, status):
    built = build_from(tmp_path, catalogue=[catalogued(7, OPS_STATUS_CODE=status)])
    assert by_number(built.snapshot["catalogue.csv"])["7"]["object_class"] == "payload_working"


def test_the_six_kinds_are_told_apart(tmp_path):
    built = build_from(
        tmp_path,
        catalogue=[
            catalogued(1, OPS_STATUS_CODE="+"),
            catalogued(2, OPS_STATUS_CODE="-"),
            catalogued(3, OPS_STATUS_CODE=""),
            catalogued(4, OBJECT_TYPE="R/B", OPS_STATUS_CODE=""),
            catalogued(5, OBJECT_TYPE="DEB", OPS_STATUS_CODE=""),
            catalogued(6, OBJECT_TYPE="UNK", OPS_STATUS_CODE=""),
        ],
    )
    kinds = {n: row["object_class"] for n, row in by_number(built.snapshot["catalogue.csv"]).items()}
    assert kinds == {
        "1": "payload_working",
        "2": "payload_not_working",
        "3": "payload_status_not_recorded",
        "4": "rocket_body",
        "5": "debris",
        "6": "unknown",
    }


def test_a_payload_with_no_status_is_not_called_not_working(tmp_path):
    built = build_from(tmp_path, catalogue=[catalogued(3, OPS_STATUS_CODE="")])
    row = by_number(built.snapshot["catalogue.csv"])["3"]
    assert row["object_class"] == "payload_status_not_recorded"


def test_a_payload_in_earth_orbit_with_an_undocumented_status_stops_the_build(tmp_path):
    with pytest.raises(snapshot.BuildError) as stopped:
        build_from(tmp_path, catalogue=[catalogued(8), catalogued(9, OPS_STATUS_CODE="?")])
    assert any("catalogue number 9 " in problem for problem in stopped.value.problems)
    assert not any("catalogue number 8 " in problem for problem in stopped.value.problems)


def test_an_odd_status_on_an_object_that_is_not_in_earth_orbit_does_not_stop_the_build(tmp_path):
    built = build_from(
        tmp_path, catalogue=[catalogued(9, OPS_STATUS_CODE="D", DECAY_DATE="2021-01-01")]
    )
    assert by_number(built.snapshot["catalogue.csv"])["9"]["object_class"] == ""


# --- the Earth-orbit rule ----------------------------------------------------


def test_only_no_decay_date_with_centre_ea_and_type_orb_is_in_earth_orbit(tmp_path):
    built = build_from(
        tmp_path,
        catalogue=[
            catalogued(1),
            catalogued(2, DECAY_DATE="2024-05-06"),  # decayed, though it still says EA and ORB
            catalogued(3, ORBIT_CENTER="25544", ORBIT_TYPE="DOC"),  # docked to object 25544
            catalogued(4, ORBIT_CENTER="MO"),  # around the Moon
            catalogued(5, ORBIT_TYPE="LAN"),  # landed, no decay date given
            catalogued(6, ORBIT_CENTER="EL1"),
        ],
    )
    table = by_number(built.snapshot["catalogue.csv"])
    assert {n: row["in_earth_orbit"] for n, row in table.items()} == {
        "1": "1", "2": "0", "3": "0", "4": "0", "5": "0", "6": "0",
    }
    assert all(row["object_class"] == "" for n, row in table.items() if n != "1")
    assert built.summary["meta"]["counts"]["in_earth_orbit"] == 1


def test_an_element_set_is_dropped_under_the_one_condition_its_object_fails(tmp_path):
    built = build_from(
        tmp_path,
        catalogue=[
            catalogued(1),
            catalogued(2, DECAY_DATE="2024-05-06"),
            catalogued(3, ORBIT_CENTER="25544", ORBIT_TYPE="DOC"),
            catalogued(4, ORBIT_CENTER="MO"),
        ],
        active=[element(1), element(2), element(3), element(4), element(5)],
    )
    assert kept_numbers(built) == ["1"]
    found = {number: row["rule_id"] for (_, number), row in rejects(built).items()}
    assert found == {
        "2": "decayed",
        "3": "docked",
        "4": "not_in_earth_orbit",
        "5": "not_in_catalogue",
    }
    assert "docked to catalogue number 25544" in rejects(built)[("gp_active.csv", "3")]["detail"]
    drawn = {n: row["has_elements"] for n, row in by_number(built.snapshot["catalogue.csv"]).items()}
    assert drawn == {"1": "1", "2": "0", "3": "0", "4": "0"}


# --- duplicates ---------------------------------------------------------------


def test_the_newest_epoch_wins_whichever_file_it_is_in(tmp_path):
    built = build_from(
        tmp_path,
        catalogue=[catalogued(1, OBJECT_TYPE="R/B", OPS_STATUS_CODE="")],
        active=[element(1, EPOCH="2026-11-29T00:00:00.000000", MEAN_ANOMALY="1.0")],
        rocket_body_search=[element(1, EPOCH="2026-11-30T00:00:00.000000", MEAN_ANOMALY="2.0")],
    )
    kept = rows_of(built.snapshot["elements.csv"])
    assert [row["MEAN_ANOMALY"] for row in kept] == ["2.0"]
    dropped = rejects(built)[("gp_active.csv", "1")]
    assert dropped["rule_id"] == "duplicate"
    assert dropped["detail"].startswith("older epoch than the copy kept")


def test_between_equal_epochs_the_first_file_then_the_earlier_row_is_kept(tmp_path):
    built = build_from(
        tmp_path,
        catalogue=[catalogued(1, OBJECT_TYPE="DEB", OPS_STATUS_CODE=""), catalogued(2)],
        active=[element(2, MEAN_ANOMALY="5.0"), element(2, MEAN_ANOMALY="6.0")],
        debris_search=[element(1, MEAN_ANOMALY="1.0")],
        rocket_body_search=[element(1, MEAN_ANOMALY="2.0")],
    )
    kept = {row["NORAD_CAT_ID"]: row["MEAN_ANOMALY"] for row in rows_of(built.snapshot["elements.csv"])}
    assert kept == {"1": "1.0", "2": "5.0"}
    by_file = rejects(built)
    assert by_file[("gp_name_rb.csv", "1")]["rule_id"] == "duplicate"
    assert "same epoch as the copy kept, other fields differ" in by_file[("gp_name_rb.csv", "1")]["detail"]
    assert by_file[("gp_active.csv", "2")]["row_number"] == "2"
    duplicate = next(r for r in built.summary["accounting"]["rules"] if r["id"] == "duplicate")
    assert duplicate["rows"] == 2 and duplicate["effect"] == "merged"


def test_an_epoch_in_the_future_is_kept_and_is_the_newest(tmp_path):
    built = build_from(
        tmp_path,
        catalogue=[catalogued(1)],
        active=[
            element(1, EPOCH="2026-11-30T00:00:00.000000", MEAN_ANOMALY="1.0"),
            element(1, EPOCH="2031-01-01T00:00:00.000000", MEAN_ANOMALY="9.0"),
        ],
    )
    kept = rows_of(built.snapshot["elements.csv"])
    assert [(row["EPOCH"], row["MEAN_ANOMALY"]) for row in kept] == [
        ("2031-01-01T00:00:00.000000", "9.0")
    ]
    assert built.summary["meta"]["element_epochs"]["newest"] == "2031-01-01T00:00:00Z"


# --- rows that cannot be read --------------------------------------------------


def test_an_unreadable_element_set_is_dropped_and_says_why(tmp_path):
    built = build_from(
        tmp_path,
        catalogue=[catalogued(n) for n in (1, 2, 3, 4, 5)],
        active=[
            element(1),
            ["TOO SHORT", "2020-001B", "2026-11-30T12:00:00"],
            element(3, EPOCH="30 November 2026"),
            element(4, MEAN_MOTION=""),
            element(5, BSTAR="n/a"),
            {**element(6), "NORAD_CAT_ID": "12A45"},
        ],
    )
    assert kept_numbers(built) == ["1"]
    details = [row["detail"] for row in rows_of(built.evidence["rejects.csv"])]
    assert details == [
        "3 fields instead of 17",
        "the epoch is not a date and time",
        "MEAN_MOTION is not written as a number",
        "BSTAR is not written as a number",
        "the catalogue number is not a whole number",
    ]
    assert {row["rule_id"] for row in rows_of(built.evidence["rejects.csv"])} == {"unreadable"}
    assert built.summary["accounting"]["unaccounted"] == 0


LOOSE_FIELDS = [
    ({"MEAN_MOTION": "."}, "MEAN_MOTION is not written as a number"),
    ({"ECCENTRICITY": "1.2.3"}, "ECCENTRICITY is not written as a number"),
    ({"INCLINATION": "--"}, "INCLINATION is not written as a number"),
    ({"RA_OF_ASC_NODE": "1e"}, "RA_OF_ASC_NODE is not written as a number"),
    ({"ARG_OF_PERICENTER": "1E5E3"}, "ARG_OF_PERICENTER is not written as a number"),
    ({"MEAN_ANOMALY": "+-.eE"}, "MEAN_ANOMALY is not written as a number"),
    ({"BSTAR": "E"}, "BSTAR is not written as a number"),
    ({"MEAN_MOTION_DOT": " 1"}, "MEAN_MOTION_DOT is not written as a number"),
    ({"MEAN_MOTION_DDOT": "1-"}, "MEAN_MOTION_DDOT is not written as a number"),
    ({"EPHEMERIS_TYPE": ""}, "EPHEMERIS_TYPE is not a whole number"),
    ({"ELEMENT_SET_NO": "x"}, "ELEMENT_SET_NO is not a whole number"),
    ({"REV_AT_EPOCH": "1.5"}, "REV_AT_EPOCH is not a whole number"),
    ({"EPOCH": "2026-13-45T99:99:99 and then some text"}, "the epoch is not a date and time"),
    ({"EPOCH": "2026-11-30T12:00:00"}, "the epoch is not a date and time"),
    ({"EPOCH": "2026-11-30T12:00:00.000"}, "the epoch is not a date and time"),
    ({"EPOCH": "2026-11-30T12:00:00.000000Z"}, "the epoch is not a date and time"),
    ({"EPOCH": "2026-02-30T12:00:00.000000"}, "the epoch is not a date and time"),
    ({"EPOCH": "2026-13-01T12:00:00.000000"}, "the epoch is not a date and time"),
    ({"EPOCH": "2026-11-30T24:00:00.000000"}, "the epoch is not a date and time"),
    ({"EPOCH": "2026-11-30T12:60:00.000000"}, "the epoch is not a date and time"),
    ({"EPOCH": "2026-11-30T12:00:60.000000"}, "the epoch is not a date and time"),
    ({"EPOCH": "2026-11-30 12:00:00.000000"}, "the epoch is not a date and time"),
]


@pytest.mark.parametrize(("fields", "detail"), LOOSE_FIELDS)
def test_text_that_only_looks_like_a_number_or_a_date_is_unreadable(tmp_path, fields, detail):
    built = build_from(tmp_path, catalogue=[catalogued(1)], active=[element(1, **fields)])
    assert kept_numbers(built) == []
    assert [(row["rule_id"], row["detail"]) for row in rows_of(built.evidence["rejects.csv"])] == [
        ("unreadable", detail)
    ]
    assert built.summary["meta"]["element_epochs"]["newest"] == ""


def test_a_row_with_several_things_wrong_is_counted_once_under_the_first(tmp_path):
    built = build_from(
        tmp_path,
        catalogue=[catalogued(1)],
        active=[element(1, EPOCH="yesterday", BSTAR="E", MEAN_MOTION=".", REV_AT_EPOCH="")],
    )
    assert [row["detail"] for row in rows_of(built.evidence["rejects.csv"])] == [
        "the epoch is not a date and time"
    ]
    assert built.summary["accounting"]["unaccounted"] == 0


@pytest.mark.parametrize(
    "epoch", ["2024-02-29T23:59:59.999999", "1957-10-04T00:00:00.000000", "2031-12-31T00:00:00.000001"]
)
def test_a_real_date_and_time_in_the_fixed_form_is_readable(tmp_path, epoch):
    built = build_from(tmp_path, catalogue=[catalogued(1)], active=[element(1, EPOCH=epoch)])
    assert [row["EPOCH"] for row in rows_of(built.snapshot["elements.csv"])] == [epoch]


def test_two_spellings_of_one_instant_cannot_meet_in_the_duplicate_rule(tmp_path):
    """Epochs are compared as text, which is only right because one form is readable."""
    built = build_from(
        tmp_path,
        catalogue=[catalogued(1)],
        active=[element(1, EPOCH="2026-11-30T12:00:00", MEAN_ANOMALY="1.0")],
        debris_search=[element(1, EPOCH="2026-11-30T12:00:00.000000", MEAN_ANOMALY="2.0")],
    )
    assert [row["MEAN_ANOMALY"] for row in rows_of(built.snapshot["elements.csv"])] == ["2.0"]
    assert [row["rule_id"] for row in rows_of(built.evidence["rejects.csv"])] == ["unreadable"]


BAD_CATALOGUE_ROWS = [
    (["SHORT ROW", "2020-001A", "2"], "catalogue row 2: 3 fields instead of 17"),
    (catalogued(2) | {"NORAD_CAT_ID": "12A45"}, "the catalogue number is not a whole number: 12A45"),
    (catalogued(2) | {"NORAD_CAT_ID": ""}, "the catalogue number is not a whole number: "),
    (catalogued(1), "catalogue number 1 is on 2 rows"),
    (catalogued(2, LAUNCH_DATE=""), "the launch date is not a date: "),
    (catalogued(2, LAUNCH_DATE="2026-99-99"), "the launch date is not a date: 2026-99-99"),
    (catalogued(2, LAUNCH_DATE="2026-02-30"), "the launch date is not a date: 2026-02-30"),
    (catalogued(2, LAUNCH_DATE="17 March 1958"), "the launch date is not a date: 17 March 1958"),
    (catalogued(2, DECAY_DATE="unknown"), "the decay date is not a date or empty: unknown"),
    (catalogued(2, DECAY_DATE=" "), "the decay date is not a date or empty:  "),
    (catalogued(2, DECAY_DATE="0000-00-00"), "the decay date is not a date or empty: 0000-00-00"),
    (catalogued(2, DECAY_DATE="2021-04-31"), "the decay date is not a date or empty: 2021-04-31"),
]


@pytest.mark.parametrize(("row", "problem"), BAD_CATALOGUE_ROWS)
def test_a_catalogue_row_that_cannot_be_read_stops_the_build_and_is_named(tmp_path, row, problem):
    with pytest.raises(snapshot.BuildError) as stopped:
        build_from(tmp_path, catalogue=[catalogued(1), row])
    assert len(stopped.value.problems) == 1
    assert stopped.value.problems[0].endswith(problem)


def test_a_catalogue_with_nothing_to_count_in_any_year_stops_the_build(tmp_path):
    with pytest.raises(snapshot.BuildError) as stopped:
        build_from(tmp_path, catalogue=[catalogued(1, OBJECT_TYPE="DEB", OPS_STATUS_CODE="")])
    assert stopped.value.title == "the history is empty"


def test_a_file_with_another_header_stops_the_build(tmp_path):
    from pipeline import paths, staging
    from pipeline.tests.conftest import raw_folder

    root = raw_folder(tmp_path, catalogue=[catalogued(1)])
    path = root / paths.RAW_DIR / staging.ELEMENT_FILES[0]
    path.write_bytes(b"NAME,ID\r\nA,1\r\n")
    with pytest.raises(snapshot.BuildError) as stopped:
        snapshot.build(paths.REPO_ROOT, root)
    assert "header" in stopped.value.problems[0]


# --- numbers, names and derived columns ----------------------------------------


def test_catalogue_numbers_are_ordered_as_numbers_and_six_digits_are_kept(tmp_path):
    numbers = [100057, 9, 99999, 10]
    built = build_from(
        tmp_path,
        catalogue=[catalogued(n) for n in numbers],
        active=[element(n) for n in numbers],
    )
    assert kept_numbers(built) == ["9", "10", "99999", "100057"]
    assert [row["norad_cat_id"] for row in rows_of(built.snapshot["catalogue.csv"])] == [
        "9", "10", "99999", "100057",
    ]


def test_the_kind_comes_from_the_catalogue_and_never_from_the_name(tmp_path):
    built = build_from(
        tmp_path,
        catalogue=[
            catalogued(1, OBJECT_NAME="RUBIN-8 & PSLV R/B", OPS_STATUS_CODE="-"),
            catalogued(2, OBJECT_NAME="ORIZURU (DEBUT)", OPS_STATUS_CODE=""),
            catalogued(3, OBJECT_NAME="DELTA 2 R/B", OBJECT_TYPE="R/B", OPS_STATUS_CODE=""),
            catalogued(4, OBJECT_NAME="USA 40 R/B DEB", OBJECT_TYPE="DEB", OPS_STATUS_CODE=""),
        ],
        debris_search=[
            element(2, OBJECT_NAME="ORIZURU (DEBUT)"),
            element(4, OBJECT_NAME="USA 40 R/B DEB"),
        ],
        rocket_body_search=[
            element(1, OBJECT_NAME="RUBIN-8 & PSLV R/B"),
            element(3, OBJECT_NAME="DELTA 2 R/B"),
            element(4, OBJECT_NAME="USA 40 R/B DEB"),
        ],
    )
    kinds = {n: row["object_class"] for n, row in by_number(built.snapshot["catalogue.csv"]).items()}
    assert kinds == {
        "1": "payload_not_working",
        "2": "payload_status_not_recorded",
        "3": "rocket_body",
        "4": "debris",
    }
    listed = {
        row["norad_cat_id"]: (row["rule_id"], row["suggested"], row["object_class"])
        for row in rows_of(built.evidence["reclassified.csv"])
    }
    assert listed == {
        "1": ("name_suggests_other_type", "R/B", "payload_not_working"),
        "2": ("name_suggests_other_type", "DEB", "payload_status_not_recorded"),
    }


def test_an_object_from_the_active_group_that_is_not_working_is_listed(tmp_path):
    built = build_from(
        tmp_path,
        catalogue=[catalogued(1), catalogued(2, OPS_STATUS_CODE="-")],
        active=[element(1), element(2)],
    )
    listed = [
        (row["rule_id"], row["norad_cat_id"]) for row in rows_of(built.evidence["reclassified.csv"])
    ]
    assert listed == [("active_group_not_working", "2")]
    assert kept_numbers(built) == ["1", "2"]


def test_the_operator_is_starlink_only_for_names_that_begin_with_it_in_capitals(tmp_path):
    names = {1: "STARLINK-1007", 2: "STARLINK", 3: "Starlink-1", 4: "NOT STARLINK-5", 5: "STARLETTE"}
    built = build_from(
        tmp_path, catalogue=[catalogued(n, OBJECT_NAME=name) for n, name in names.items()]
    )
    operators = {n: row["operator"] for n, row in by_number(built.snapshot["catalogue.csv"]).items()}
    assert operators == {"1": "Starlink", "2": "Starlink", "3": "", "4": "", "5": ""}


def test_the_launch_year_is_the_year_of_the_launch_date(tmp_path):
    built = build_from(tmp_path, catalogue=[catalogued(1, LAUNCH_DATE="1958-03-17")])
    assert by_number(built.snapshot["catalogue.csv"])["1"]["launch_year"] == "1958"


def test_text_is_copied_as_written(tmp_path):
    built = build_from(
        tmp_path,
        catalogue=[catalogued(1, OBJECT_NAME="SHUNTIAN ", OWNER="PRC")],
        active=[element(1, OBJECT_NAME="SHUNTIAN", BSTAR=".34150922E-4", MEAN_MOTION="0.95297296")],
    )
    assert by_number(built.snapshot["catalogue.csv"])["1"]["object_name"] == "SHUNTIAN "
    kept = rows_of(built.snapshot["elements.csv"])[0]
    assert (kept["BSTAR"], kept["MEAN_MOTION"]) == (".34150922E-4", "0.95297296")


def test_staging_keeps_every_row_with_its_number_and_changes_nothing(tmp_path):
    conn = working_database(
        tmp_path,
        catalogue=[catalogued(1, OBJECT_NAME=" PADDED ")],
        active=[element(1)],
        rocket_body_search=[element(1), element(1)],
    )
    assert conn.execute("SELECT OBJECT_NAME, row_number FROM raw_satcat").fetchall() == [
        (" PADDED ", 1)
    ]
    assert conn.execute(
        "SELECT file_order, row_number FROM raw_gp ORDER BY file_order, row_number"
    ).fetchall() == [(1, 1), (3, 1), (3, 2)]
    assert conn.execute("SELECT typeof(MEAN_MOTION), typeof(NORAD_CAT_ID) FROM raw_gp").fetchone() == (
        "text", "text",
    )


# --- the history ---------------------------------------------------------------


def test_the_history_counts_payloads_and_rocket_bodies_at_each_year_end(tmp_path):
    built = build_from(
        tmp_path,
        catalogue=[
            catalogued(1, LAUNCH_DATE="1960-06-01"),  # still up
            catalogued(2, LAUNCH_DATE="1960-06-01", DECAY_DATE="1962-03-01", ORBIT_TYPE="IMP"),
            catalogued(3, LAUNCH_DATE="1961-12-31", OBJECT_TYPE="R/B", OPS_STATUS_CODE=""),
            catalogued(4, LAUNCH_DATE="1960-01-01", OBJECT_TYPE="DEB", OPS_STATUS_CODE=""),
            catalogued(5, LAUNCH_DATE="1960-01-01", DECAY_DATE="1963-01-01", ORBIT_CENTER="MO"),
            catalogued(6, LAUNCH_DATE="1960-01-01", ORBIT_CENTER="25544", ORBIT_TYPE="DOC"),
            catalogued(7, LAUNCH_DATE="1962-02-02", DECAY_DATE="1962-12-31"),  # up and down in one year
            catalogued(8, LAUNCH_DATE="1963-05-05"),
        ],
    )
    history = rows_of(built.snapshot["history.csv"])
    assert [
        (h["year"], h["through_date"], h["payloads_in_earth_orbit"], h["rocket_bodies_in_earth_orbit"])
        for h in history
    ] == [
        ("1960", "1960-12-31", "2", "0"),
        ("1961", "1961-12-31", "2", "1"),
        ("1962", "1962-12-31", "1", "1"),
        ("1963", "1963-05-05", "2", "1"),
    ]
    assert [(h["payloads_launched"], h["rocket_bodies_launched"]) for h in history] == [
        ("4", "0"), ("0", "1"), ("1", "0"), ("1", "0"),
    ]


def test_the_last_year_of_the_history_equals_today_for_payloads_and_rocket_bodies(real_build):
    last = rows_of(real_build.snapshot["history.csv"])[-1]
    by_class = real_build.summary["meta"]["counts"]["in_earth_orbit_by_class"]
    payloads = sum(by_class[kind] for kind in by_class if kind.startswith("payload_"))
    assert int(last["payloads_in_earth_orbit"]) == payloads
    assert int(last["rocket_bodies_in_earth_orbit"]) == by_class["rocket_body"]
