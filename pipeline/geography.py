"""The two outputs that are about places on the Earth, not about objects in orbit.

``cities.csv`` is the list the page finds a visitor's nearest large city in.
``places.json`` is a grid over the whole Earth, one cell every tenth of a
degree, each cell named by the country or the sea its centre lies in; the
page looks up the place under an object in it.

Both are made from the Natural Earth files in ``data/raw/naturalearth`` and
from nothing else. Names are copied as the files write them. Nothing here
reads the clock or depends on the order of a dictionary, so the same raw
files give the same bytes.

The rule of the grid, stated once: a cell takes the country its centre is
inside; where two countries overlap there, the smaller; with no country, the
marine area, again the smaller of two; with neither, no name.
"""

import json
import math
from pathlib import Path

from . import files, paths

PLACES_FILE = "naturalearth/ne_50m_populated_places_simple.geojson"
COUNTRIES_FILE = "naturalearth/ne_50m_admin_0_countries.geojson"
MARINE_FILE = "naturalearth/ne_50m_geography_marine_polys.geojson"
GEOGRAPHY_FILES = (PLACES_FILE, COUNTRIES_FILE, MARINE_FILE)

CITIES_HEADER = ("name", "country", "latitude", "longitude", "population")

# The grid: one cell every tenth of a degree, rows from the north pole down,
# columns from longitude -180 eastwards.
CELLS_PER_DEGREE = 10
GRID_ROWS = 180 * CELLS_PER_DEGREE
GRID_COLUMNS = 360 * CELLS_PER_DEGREE

COUNTRY = "country"
MARINE = "marine"


class GeographyError(Exception):
    """A Natural Earth file is not in the form this module reads."""


def read_features(path: Path) -> list[dict]:
    try:
        document = json.loads(path.read_bytes().decode("utf-8"))
        features = document["features"]
    except (OSError, ValueError, KeyError) as error:
        raise GeographyError(f"{path.name}: not a readable feature collection ({error})") from error
    if not isinstance(features, list) or not features:
        raise GeographyError(f"{path.name}: holds no features")
    return features


# --- the cities --------------------------------------------------------------


def city_rows(features: list[dict]) -> list[tuple[str, str, str, str, int]]:
    """One row per populated place: name, country, latitude, longitude, population.

    Sorted by population, largest first, then by name and country, so that
    the order does not depend on the order of the file. Coordinates are
    written to four decimal places, about eleven metres.
    """
    rows = []
    for number, feature in enumerate(features):
        properties = feature.get("properties") or {}
        try:
            name = str(properties["name"])
            country = str(properties["adm0name"])
            latitude = float(properties["latitude"])
            longitude = float(properties["longitude"])
            population = int(properties["pop_max"])
        except (KeyError, TypeError, ValueError) as error:
            raise GeographyError(f"populated place {number}: {error}") from error
        if not name or not (-90 <= latitude <= 90) or not (-180 <= longitude <= 180):
            raise GeographyError(f"populated place {number}: not a named place on the Earth")
        rows.append((name, country, f"{latitude:.4f}", f"{longitude:.4f}", population))
    rows.sort(key=lambda row: (-row[4], row[0], row[1], row[2], row[3]))
    return rows


# --- the grid ----------------------------------------------------------------


def rings_of(geometry: dict) -> list[list]:
    """Every ring of a polygon or a set of polygons: outlines and holes alike."""
    kind = geometry.get("type")
    if kind == "Polygon":
        return list(geometry["coordinates"])
    if kind == "MultiPolygon":
        return [ring for polygon in geometry["coordinates"] for ring in polygon]
    raise GeographyError(f"a geometry of type {kind} is not an area")


def ring_area(ring: list) -> float:
    """The area a ring encloses, in square degrees: used only to say which of two is smaller."""
    total = 0.0
    for (x0, y0), (x1, y1) in zip(ring, ring[1:]):
        total += x0 * y1 - x1 * y0
    return abs(total) / 2


def crossings(rings: list[list]) -> dict[int, list[float]]:
    """For each grid row, the longitudes at which the outline crosses the row's centre line.

    A point is inside when a line from it crosses the outline an odd number
    of times; holes are rings like any other, so they come out by themselves.
    An edge counts for a row when the row's centre latitude is at or above
    its lower end and below its upper end, so a corner is counted once.
    """
    by_row: dict[int, list[float]] = {}
    for ring in rings:
        for (x0, y0), (x1, y1) in zip(ring, ring[1:]):
            if y0 == y1:
                continue
            low, high = (y0, y1) if y0 < y1 else (y1, y0)
            # Row r has its centre at latitude 90 - (r + 0.5) / CELLS_PER_DEGREE. The range is
            # taken one row wide of the edge at each end, and the one comparison below decides:
            # two formulas for the same centre can round apart where a corner lies exactly on
            # a row's centre line, and then the corner is counted by neither of its two edges.
            first = math.floor((90 - high) * CELLS_PER_DEGREE - 0.5)
            last = math.ceil((90 - low) * CELLS_PER_DEGREE - 0.5) + 1
            for row in range(max(first, 0), min(last, GRID_ROWS - 1) + 1):
                centre = 90 - (row + 0.5) / CELLS_PER_DEGREE
                if not (low <= centre < high):
                    continue
                by_row.setdefault(row, []).append(x0 + (centre - y0) * (x1 - x0) / (y1 - y0))
    return by_row


def paint(grid: list[list[int]], rings: list[list], name_id: int) -> None:
    """Gives ``name_id`` to every cell whose centre is inside the outline."""
    for row, xs in crossings(rings).items():
        xs.sort()
        cells = grid[row]
        for start, end in zip(xs[0::2], xs[1::2]):
            # Column c has its centre at longitude -180 + (c + 0.5) / CELLS_PER_DEGREE.
            first = max(math.ceil((start + 180) * CELLS_PER_DEGREE - 0.5), 0)
            beyond = min(math.ceil((end + 180) * CELLS_PER_DEGREE - 0.5), GRID_COLUMNS)
            if beyond > first:
                cells[first:beyond] = [name_id] * (beyond - first)


def named_areas(features: list[dict], name_field: str, kind: str, source: str) -> list[dict]:
    areas = []
    for number, feature in enumerate(features):
        name = (feature.get("properties") or {}).get(name_field)
        if not isinstance(name, str) or not name:
            raise GeographyError(f"{source}: feature {number} has no {name_field}")
        rings = rings_of(feature.get("geometry") or {})
        areas.append(
            {"name": name, "kind": kind, "rings": rings, "area": sum(ring_area(r) for r in rings)}
        )
    return areas


def place_grid(countries: list[dict], marine: list[dict]) -> dict:
    """The grid as the page reads it, and the counts the accounting states."""
    country_areas = named_areas(countries, "ADMIN", COUNTRY, COUNTRIES_FILE)
    marine_areas = named_areas(marine, "name", MARINE, MARINE_FILE)
    # One entry per distinct name and kind, in the order of kind, then name. Entry 0 is "no name".
    keys = sorted({(a["kind"], a["name"]) for a in country_areas + marine_areas})
    id_of = {key: number + 1 for number, key in enumerate(keys)}
    grid = [[0] * GRID_COLUMNS for _ in range(GRID_ROWS)]
    # Later paint lies over earlier paint: the seas first, then the countries, and within each
    # the larger first, so that of two that overlap the smaller is the one that stays.
    for areas in (marine_areas, country_areas):
        for area in sorted(areas, key=lambda a: (-a["area"], a["name"])):
            paint(grid, area["rings"], id_of[(area["kind"], area["name"])])

    rows = []
    runs = 0
    cells = {COUNTRY: 0, MARINE: 0, "none": 0}
    kind_of_id = {number: kind for (kind, _), number in id_of.items()}
    for line in grid:
        parts = []
        start = 0
        for column in range(1, GRID_COLUMNS + 1):
            if column == GRID_COLUMNS or line[column] != line[start]:
                parts.append(f"{start} {line[start]}")
                cells[kind_of_id.get(line[start], "none")] += column - start
                start = column
        runs += len(parts)
        rows.append(" ".join(parts))
    return {
        "document": {
            "cell_degrees": 1 / CELLS_PER_DEGREE,
            "columns": GRID_COLUMNS,
            "rows": GRID_ROWS,
            "names": ["", *(name for _, name in keys)],
            "kinds": ["", *(kind for kind, _ in keys)],
            "row_runs": rows,
        },
        "runs": runs,
        "cells": cells,
        "names": {COUNTRY: len({k for k in keys if k[0] == COUNTRY}), MARINE: len({k for k in keys if k[0] == MARINE})},
        "features": {COUNTRY: len(country_areas), MARINE: len(marine_areas)},
    }


def build(data_root: Path) -> dict:
    """Both outputs as bytes, with the counts behind them."""
    raw = data_root / paths.RAW_DIR
    cities = city_rows(read_features(raw / PLACES_FILE))
    grid = place_grid(read_features(raw / COUNTRIES_FILE), read_features(raw / MARINE_FILE))
    return {
        "cities.csv": files.csv_bytes(CITIES_HEADER, cities),
        "places.json": files.json_bytes(grid["document"]),
        "summary": {
            "inputs": [
                {
                    "path": f"{paths.RAW_DIR}/{name}",
                    "bytes": (raw / name).stat().st_size,
                    "sha256": files.sha256_file(raw / name),
                }
                for name in GEOGRAPHY_FILES
            ],
            "cities": len(cities),
            "grid": {
                "cell_degrees": 1 / CELLS_PER_DEGREE,
                "cells": GRID_ROWS * GRID_COLUMNS,
                "cells_in_a_country": grid["cells"][COUNTRY],
                "cells_in_a_marine_area": grid["cells"][MARINE],
                "cells_without_a_name": grid["cells"]["none"],
                "runs": grid["runs"],
                "country_features": grid["features"][COUNTRY],
                "marine_features": grid["features"][MARINE],
                "country_names": grid["names"][COUNTRY],
                "marine_names": grid["names"][MARINE],
            },
        },
    }
