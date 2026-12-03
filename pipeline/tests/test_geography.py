"""The city list and the place grid: the two outputs made from the Natural Earth files."""

import json

import pytest

from pipeline import geography, paths, snapshot
from pipeline.tests.conftest import (
    REPO_ROOT,
    area,
    catalogued,
    element,
    geography_files,
    place,
    raw_folder,
    rows_of,
    square,
)


def grid_of(document: dict) -> list[list[int]]:
    """The grid written out again in full: one name number for every cell."""
    rows = []
    for line in document["row_runs"]:
        numbers = [int(part) for part in line.split(" ")]
        starts, ids = numbers[0::2], numbers[1::2]
        cells = []
        for at, start in enumerate(starts):
            end = starts[at + 1] if at + 1 < len(starts) else document["columns"]
            cells += [ids[at]] * (end - start)
        rows.append(cells)
    return rows


def name_at(document: dict, grid: list[list[int]], latitude: float, longitude: float) -> str:
    row = min(document["rows"] - 1, int((90 - latitude) * geography.CELLS_PER_DEGREE))
    column = min(document["columns"] - 1, int((longitude + 180) * geography.CELLS_PER_DEGREE))
    return document["names"][grid[row][column]]


def small_grid(tmp_path, **contents):
    built = geography.build(geography_files(tmp_path, **contents))
    document = json.loads(built["places.json"])
    return built, document, grid_of(document)


# --- the cities --------------------------------------------------------------------


def test_every_populated_place_is_a_row_largest_first_with_four_decimal_places(tmp_path):
    built, _, _ = small_grid(
        tmp_path,
        places=(
            place("Small", "A", 1.23456789, -2.5, 10),
            place("Large", "B", -45, 170.00004, 9000),
            place("Also small", "A", 0, 0, 10),
        ),
    )
    assert rows_of(built["cities.csv"]) == [
        {"name": "Large", "country": "B", "latitude": "-45.0000", "longitude": "170.0000", "population": "9000"},
        {"name": "Also small", "country": "A", "latitude": "0.0000", "longitude": "0.0000", "population": "10"},
        {"name": "Small", "country": "A", "latitude": "1.2346", "longitude": "-2.5000", "population": "10"},
    ]
    assert built["summary"]["cities"] == 3


def test_the_order_of_the_cities_does_not_depend_on_the_order_of_the_file(tmp_path):
    towns = [place("B", "X", 1, 1, 5), place("A", "X", 2, 2, 5), place("C", "X", 3, 3, 7)]
    first = geography.build(geography_files(tmp_path / "a", places=towns))["cities.csv"]
    second = geography.build(geography_files(tmp_path / "b", places=towns[::-1]))["cities.csv"]
    assert first == second


def test_a_place_that_is_not_on_the_earth_stops_the_build(tmp_path):
    root = geography_files(tmp_path, places=(place("Nowhere", "X", 95, 0, 1),))
    with pytest.raises(geography.GeographyError):
        geography.build(root)


# --- the grid ----------------------------------------------------------------------


def test_a_cell_is_named_by_the_country_its_centre_is_in_and_else_by_the_sea(tmp_path):
    built, document, grid = small_grid(tmp_path)
    assert name_at(document, grid, 5, 5) == "Northland"
    assert name_at(document, grid, -10, -10) == "Wide Sea"
    assert name_at(document, grid, 60, 100) == ""
    assert document["kinds"][document["names"].index("Northland")] == "country"
    assert document["kinds"][document["names"].index("Wide Sea")] == "marine"
    cells = built["summary"]["grid"]
    assert cells["cells_in_a_country"] == 100 * 100
    assert cells["cells_in_a_marine_area"] == 500 * 500 - 100 * 100
    assert (
        cells["cells_in_a_country"] + cells["cells_in_a_marine_area"] + cells["cells_without_a_name"]
        == cells["cells"]
    )


def test_a_cell_belongs_to_an_area_only_when_its_centre_is_inside(tmp_path):
    # The outline ends between two cell centres: the cell whose centre is outside is not named.
    _, document, grid = small_grid(
        tmp_path, countries=(area("ADMIN", "Edge", square(0, 0, 1.04, 1.06)),)
    )
    assert name_at(document, grid, 0.95, 0.95) == "Edge"
    assert name_at(document, grid, 0.95, 1.01) == "Wide Sea"
    assert name_at(document, grid, 1.01, 0.95) == "Edge"
    assert name_at(document, grid, 1.11, 0.95) == "Wide Sea"


def test_where_two_areas_overlap_the_smaller_names_the_cell(tmp_path):
    _, document, grid = small_grid(
        tmp_path,
        countries=(
            area("ADMIN", "Small", square(2, 2, 4, 4)),
            area("ADMIN", "Large", square(0, 0, 10, 10)),
        ),
        seas=(
            area("name", "Bay", square(20, 20, 22, 22)),
            area("name", "Ocean", square(-50, -50, 50, 50)),
        ),
    )
    assert name_at(document, grid, 3, 3) == "Small"
    assert name_at(document, grid, 7, 7) == "Large"
    assert name_at(document, grid, 21, 21) == "Bay"
    assert name_at(document, grid, 30, 30) == "Ocean"


def test_a_hole_in_an_outline_is_not_part_of_the_area(tmp_path):
    _, document, grid = small_grid(
        tmp_path,
        countries=(area("ADMIN", "Ring", square(0, 0, 10, 10), square(4, 4, 6, 6)),),
        seas=(area("name", "Lake", square(4, 4, 6, 6)),),
    )
    assert name_at(document, grid, 2, 2) == "Ring"
    assert name_at(document, grid, 5, 5) == "Lake"


def test_a_corner_exactly_on_a_row_centre_is_counted_once(tmp_path):
    # 22.85 is the centre latitude of a row, and the outline has a corner exactly there, on its
    # eastern side. Counted by neither of its two edges, the row would have one crossing and
    # the area would not be painted along it.
    outline = [[0, 20], [10, 20], [10, 22.85], [10, 25], [0, 25], [0, 20]]
    assert all(len(xs) % 2 == 0 for xs in geography.crossings([outline]).values())
    _, document, grid = small_grid(tmp_path, countries=(area("ADMIN", "Corner", outline),))
    for latitude in (22.75, 22.85, 22.95):
        assert name_at(document, grid, latitude, 5) == "Corner"
        assert name_at(document, grid, latitude, 9.95) == "Corner"
        assert name_at(document, grid, latitude, 10.05) == "Wide Sea"


def test_two_builds_give_the_same_bytes(tmp_path):
    first = geography.build(geography_files(tmp_path / "a"))
    second = geography.build(geography_files(tmp_path / "b"))
    assert first["places.json"] == second["places.json"]
    assert first["cities.csv"] == second["cities.csv"]


def test_a_file_that_is_not_a_feature_collection_stops_the_build(tmp_path):
    root = raw_folder(tmp_path, catalogue=[catalogued(1)], active=[element(1)])
    (root / paths.RAW_DIR / geography.MARINE_FILE).write_bytes(b"{}")
    with pytest.raises(snapshot.BuildError):
        snapshot.build(REPO_ROOT, root)


# --- the real files ----------------------------------------------------------------


def inside(rings: list, longitude: float, latitude: float) -> bool:
    """Whether a point is inside an outline, by counting crossings of a line to the east.

    Written apart from the pipeline's own filling of rows, so that the two
    can disagree.
    """
    odd = False
    for ring in rings:
        for (x0, y0), (x1, y1) in zip(ring, ring[1:]):
            if (y0 > latitude) != (y1 > latitude):
                if longitude < x0 + (latitude - y0) * (x1 - x0) / (y1 - y0):
                    odd = not odd
    return odd


def test_the_real_grid_names_each_sampled_cell_as_the_outlines_themselves_do(real_build):
    document = json.loads(real_build.snapshot["places.json"])
    grid = grid_of(document)
    raw = REPO_ROOT / paths.RAW_DIR
    countries = geography.read_features(raw / geography.COUNTRIES_FILE)
    marine = geography.read_features(raw / geography.MARINE_FILE)
    checked = 0
    # A fixed scatter of cells over the whole Earth: every 97th row and every 131st column.
    for row in range(3, document["rows"], 97):
        for column in range(5, document["columns"], 131):
            latitude = 90 - (row + 0.5) / geography.CELLS_PER_DEGREE
            longitude = -180 + (column + 0.5) / geography.CELLS_PER_DEGREE
            name = document["names"][grid[row][column]]
            kind = document["kinds"][grid[row][column]]
            in_countries = {
                f["properties"]["ADMIN"]
                for f in countries
                if inside(geography.rings_of(f["geometry"]), longitude, latitude)
            }
            in_seas = {
                f["properties"]["name"]
                for f in marine
                if inside(geography.rings_of(f["geometry"]), longitude, latitude)
            }
            if in_countries:
                assert kind == "country" and name in in_countries, (latitude, longitude)
            elif in_seas:
                assert kind == "marine" and name in in_seas, (latitude, longitude)
            else:
                assert name == "", (latitude, longitude)
            checked += 1
    assert checked > 500


def test_every_real_outline_crosses_every_row_an_even_number_of_times():
    # An outline is closed, so a row's centre line goes in as often as it comes out. An odd
    # count means a corner was dropped, and the row is then painted wrongly from there east.
    raw = REPO_ROOT / paths.RAW_DIR
    odd = []
    for file, field in ((geography.COUNTRIES_FILE, "ADMIN"), (geography.MARINE_FILE, "name")):
        for feature in geography.read_features(raw / file):
            rows = geography.crossings(geography.rings_of(feature["geometry"]))
            odd += [(feature["properties"][field], row) for row, xs in rows.items() if len(xs) % 2]
    assert odd == []


def test_the_real_outputs_hold_every_place_and_every_cell(real_build):
    raw = REPO_ROOT / paths.RAW_DIR
    cities = rows_of(real_build.snapshot["cities.csv"])
    assert len(cities) == len(geography.read_features(raw / geography.PLACES_FILE))
    populations = [int(row["population"]) for row in cities]
    assert populations == sorted(populations, reverse=True)
    document = json.loads(real_build.snapshot["places.json"])
    assert (document["rows"], document["columns"]) == (1800, 3600)
    assert len(document["row_runs"]) == document["rows"]
    assert all(len(cells) == document["columns"] for cells in grid_of(document))
    summary = real_build.summary["geography"]
    assert json.loads(real_build.snapshot["meta.json"])["geography_inputs"] == summary["inputs"]
    assert summary["grid"]["runs"] == sum(len(line.split(" ")) // 2 for line in document["row_runs"])
