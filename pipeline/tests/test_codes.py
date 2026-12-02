"""Code tables come from the saved documentation pages and from nowhere else."""

import csv
import io

import pytest

from pipeline import codes, paths

TWO_COLUMN_PAGE = """
<table><thead><tr><th>Code</th><th>Description</th></tr></thead>
<tbody>
<tr><td class="center">+</td><td>Operational</td></tr>
<!-- <tr><td>U</td><td>Hidden</td></tr> -->
<tr><td>P</td><td>Partially&nbsp;Operational<br>Partially fulfilling
   its mission</td></tr>
<tr><td colspan="2">Not a code row</td></tr>
</tbody></table>
"""

FORMAT_PAGE = """
<table>
<tr><td>OBJECT_TYPE</td><td><ul><li>PAY = Payload</li><li>R/B = Rocket body</li></ul></td></tr>
<tr><td>ORBIT_CENTER</td><td><ul><li>EA = Earth</li><li>Number for docked objects</li></ul></td></tr>
</table>
<h2>Legacy Text Data Format</h2>
<table><tr><td>OBJECT_TYPE</td><td><ul><li>OLD = Old layout</li></ul></td></tr></table>
"""


def test_two_column_rows_keep_visible_text_and_skip_comments():
    assert codes.two_column_rows(TWO_COLUMN_PAGE) == [
        ("+", "Operational"),
        ("P", "Partially Operational Partially fulfilling its mission"),
    ]


def test_field_rows_read_the_current_format_only_and_keep_remarks():
    assert codes.field_rows(FORMAT_PAGE, "OBJECT_TYPE") == [
        ("PAY", "Payload"),
        ("R/B", "Rocket body"),
    ]
    assert codes.field_rows(FORMAT_PAGE, "ORBIT_CENTER") == [
        ("EA", "Earth"),
        ("", "Number for docked objects"),
    ]


def test_a_page_without_the_expected_table_stops_the_run():
    with pytest.raises(ValueError):
        codes.two_column_rows("<p>moved</p>")
    with pytest.raises(ValueError):
        codes.field_rows(FORMAT_PAGE, "NO_SUCH_FIELD")


def test_this_repository_holds_the_tables_its_pages_give():
    assert codes.check(paths.REPO_ROOT) == []


def test_a_table_edited_by_hand_is_noticed(tmp_path):
    for name, data in codes.tables(paths.REPO_ROOT).items():
        (tmp_path / paths.CODES_DIR).mkdir(parents=True, exist_ok=True)
        (tmp_path / paths.CODES_DIR / name).write_bytes(data)
    pages = tmp_path / codes.PAGES
    pages.mkdir(parents=True)
    for page in (paths.REPO_ROOT / codes.PAGES).glob("*.html"):
        (pages / page.name).write_bytes(page.read_bytes())
    assert codes.check(tmp_path) == []

    target = tmp_path / paths.CODES_DIR / "ops_status.csv"
    target.write_bytes(target.read_bytes().replace(b"Operational", b"Working", 1))
    assert codes.check(tmp_path) == [
        f"code table differs from the saved page: {paths.CODES_DIR}/ops_status.csv"
    ]


def test_every_object_type_in_the_catalogue_is_documented():
    documented = {
        row["code"]
        for row in csv.DictReader(
            io.StringIO(codes.tables(paths.REPO_ROOT)["object_type.csv"].decode("utf-8"))
        )
    }
    with open(
        paths.REPO_ROOT / paths.RAW_DIR / "celestrak" / "satcat.csv", encoding="utf-8", newline=""
    ) as handle:
        present = {row["OBJECT_TYPE"] for row in csv.DictReader(handle)}
    assert present <= documented
