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
