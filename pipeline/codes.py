"""Code tables, read out of the publisher's own documentation pages.

The catalogue uses short codes (an owner, an operational status, an object
type, an orbit centre, an orbit type, a data status). Their meanings are
published as web pages, saved unchanged in ``data/raw/celestrak/pages``. This
module turns those pages into ``code,meaning`` tables in ``data/codes`` so
that SQL can join against them.

Rule: a meaning is never typed in. Every row comes from the saved page, and
``check`` fails when a table in ``data/codes`` is not what the pages give.
A code that appears in the data but not on a page has no row here and is
shown as the raw code.
"""

import html
import re
from pathlib import Path

from . import files, paths

PAGES = "data/raw/celestrak/pages"
HEADER = ("code", "meaning")

# Tables published as one table of two columns: file to write, page to read.
TWO_COLUMN_PAGES = {
    "ops_status.csv": "status.html",
    "owner.csv": "sources.html",
}
# Tables published as a list inside one cell of the format page: file, field.
FORMAT_PAGE = "satcat-format.html"
FORMAT_FIELDS = {
    "object_type.csv": "OBJECT_TYPE",
    "orbit_center.csv": "ORBIT_CENTER",
    "orbit_type.csv": "ORBIT_TYPE",
    "data_status.csv": "DATA_STATUS_CODE",
}
# The format page describes the CSV file first and an older text layout after it.
FORMAT_PAGE_END = "Legacy Text Data Format"


def without_comments(page: str) -> str:
    """A page with its HTML comments removed: what is commented out is not published."""
    return re.sub(r"(?s)<!--.*?-->", "", page)


def clean(fragment: str) -> str:
    """The visible text of a piece of HTML: no comments, no tags, single spaces."""
    fragment = without_comments(fragment)
    fragment = re.sub(r"(?i)<br\s*/?>", " ", fragment)
    fragment = re.sub(r"(?s)<[^>]+>", "", fragment)
    return re.sub(r"\s+", " ", html.unescape(fragment)).strip()


def two_column_rows(page: str) -> list[tuple[str, str]]:
    """Rows of the page's table body that have exactly two cells."""
    body = re.search(r"(?is)<tbody>(.*?)</tbody>", without_comments(page))
    if not body:
        raise ValueError("the page has no table body")
    rows = []
    for row in re.findall(r"(?is)<tr[^>]*>(.*?)</tr>", body.group(1)):
        cells = re.findall(r"(?is)<t[dh][^>]*>(.*?)</t[dh]>", row)
        if len(cells) == 2:
            rows.append((clean(cells[0]), clean(cells[1])))
    if not rows:
        raise ValueError("the page's table has no two-cell rows")
    return rows


def field_rows(page: str, field: str) -> list[tuple[str, str]]:
    """The ``CODE = meaning`` list items in the cell that follows a field's name.

    An item without `` = `` is a remark, not a code; it is kept with an empty
    code so that nothing on the page is silently left out.
    """
    current = without_comments(page).split(FORMAT_PAGE_END)[0]
    cell = re.search(
        r"(?is)<td[^>]*>\s*" + re.escape(field) + r"\s*</td>\s*<td[^>]*>(.*?)</td>", current
    )
    if not cell:
        raise ValueError(f"the format page has no cell for {field}")
    rows = []
    for item in re.findall(r"(?is)<li>(.*?)</li>", cell.group(1)):
        text = clean(item)
        if " = " in text:
            code, meaning = text.split(" = ", 1)
            rows.append((code, meaning))
        else:
            rows.append(("", text))
    if not rows:
        raise ValueError(f"the format page lists no values for {field}")
    return rows


def read_page(root: Path, name: str) -> str:
    return (root / PAGES / name).read_text(encoding="utf-8")


def tables(root: Path) -> dict[str, bytes]:
    """Every code table as the bytes it should have, by file name."""
    result = {}
    for name, page in TWO_COLUMN_PAGES.items():
        result[name] = files.csv_bytes(HEADER, two_column_rows(read_page(root, page)))
    format_page = read_page(root, FORMAT_PAGE)
    for name, field in FORMAT_FIELDS.items():
        result[name] = files.csv_bytes(HEADER, field_rows(format_page, field))
    return result


def write(root: Path) -> list[str]:
    written = []
    for name, data in sorted(tables(root).items()):
        files.write_bytes(root / paths.CODES_DIR / name, data)
        written.append(f"{paths.CODES_DIR}/{name}")
    return written


def check(root: Path) -> list[str]:
    problems = []
    expected = tables(root)
    folder = root / paths.CODES_DIR
    for name, data in sorted(expected.items()):
        path = folder / name
        if not path.is_file():
            problems.append(f"missing code table: {paths.CODES_DIR}/{name}")
        elif path.read_bytes() != data:
            problems.append(f"code table differs from the saved page: {paths.CODES_DIR}/{name}")
    if folder.is_dir():
        for path in sorted(folder.iterdir()):
            if path.name not in expected:
                problems.append(f"file with no source page: {paths.CODES_DIR}/{path.name}")
    return problems
