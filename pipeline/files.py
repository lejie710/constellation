"""The one place that decides what bytes the pipeline writes.

Rule: the same input gives the same bytes on every machine. So every output is
written through the functions below, which fix the encoding (UTF-8, no byte
order mark), the line ending (a single line feed, also on Windows), the order
of keys in JSON and the final newline. Nothing here reads the clock, the
locale or the platform.
"""

import csv
import hashlib
import io
import json
from pathlib import Path
from typing import Any, Iterable, Sequence

LINE_END = "\n"
ENCODING = "utf-8"


def sha256_bytes(data: bytes) -> str:
    return hashlib.sha256(data).hexdigest()


def sha256_file(path: Path) -> str:
    digest = hashlib.sha256()
    with open(path, "rb") as handle:
        for block in iter(lambda: handle.read(1 << 20), b""):
            digest.update(block)
    return digest.hexdigest()


# Between two fields of one column in a column-by-column output: the ASCII unit separator,
# a character made for this and found in no published field.
UNIT_SEPARATOR = "\x1f"


def text_bytes(text: str) -> bytes:
    """The bytes of a text output: no carriage return, exactly one final newline."""
    if "\r" in text:
        raise ValueError("an output text must not contain a carriage return")
    if not text.endswith(LINE_END) or text.endswith(LINE_END * 2):
        raise ValueError("an output text must end with exactly one newline")
    return text.encode(ENCODING)


def csv_bytes(header: Sequence[str], rows: Iterable[Sequence[Any]]) -> bytes:
    """The bytes of a CSV output. A field is quoted only when it has to be."""
    buffer = io.StringIO(newline="")
    writer = csv.writer(buffer, lineterminator=LINE_END, quoting=csv.QUOTE_MINIMAL)
    width = len(header)
    writer.writerow(header)
    for number, row in enumerate(rows, start=1):
        if len(row) != width:
            raise ValueError(f"row {number} has {len(row)} fields, the header has {width}")
        for value in row:
            if isinstance(value, float):
                raise TypeError(
                    f"row {number} holds a float; pass text or a whole number so the "
                    "written digits never depend on how a float is printed"
                )
            if isinstance(value, str) and ("\r" in value or "\n" in value):
                raise ValueError(f"row {number} holds a line break inside a field")
        writer.writerow(row)
    return buffer.getvalue().encode(ENCODING)


def columns_bytes(header: Sequence[str], rows: Iterable[Sequence[Any]]) -> bytes:
    """The bytes of a column-by-column output: the same fields as a CSV, in another order.

    The first line holds the column names with commas between them. Each following
    line is one column: the field of every row, in row order, with the unit separator
    between them. Every field is the text it would be in the CSV, so the CSV can be
    rebuilt from this form exactly. Fields of one column resemble each other more than
    fields of one row do, so this form is smaller once a server has compressed it.
    """
    kept = [tuple(row) for row in rows]
    width = len(header)
    for name in header:
        if "," in name or UNIT_SEPARATOR in name or "\n" in name or "\r" in name:
            raise ValueError(f"the column name {name!r} cannot be written in a list of names")
    for number, row in enumerate(kept, start=1):
        if len(row) != width:
            raise ValueError(f"row {number} has {len(row)} fields, the header has {width}")
        for value in row:
            if isinstance(value, float):
                raise TypeError(
                    f"row {number} holds a float; pass text or a whole number so the "
                    "written digits never depend on how a float is printed"
                )
            if isinstance(value, str) and (
                "\r" in value or "\n" in value or UNIT_SEPARATOR in value
            ):
                raise ValueError(f"row {number} holds a line break or a separator inside a field")
    lines = [",".join(header)]
    lines.extend(UNIT_SEPARATOR.join("" if row[at] is None else str(row[at]) for row in kept) for at in range(width))
    return (LINE_END.join(lines) + LINE_END).encode(ENCODING)


def json_bytes(value: Any) -> bytes:
    """The bytes of a JSON output: keys sorted, two-space indent, ASCII only."""
    text = json.dumps(value, indent=2, sort_keys=True, ensure_ascii=True, allow_nan=False)
    return (text + LINE_END).encode(ENCODING)


def write_bytes(path: Path, data: bytes) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    with open(path, "wb") as handle:
        handle.write(data)


def write_text(path: Path, text: str) -> None:
    write_bytes(path, text_bytes(text))


def write_csv(path: Path, header: Sequence[str], rows: Iterable[Sequence[Any]]) -> None:
    write_bytes(path, csv_bytes(header, rows))


def write_json(path: Path, value: Any) -> None:
    write_bytes(path, json_bytes(value))
