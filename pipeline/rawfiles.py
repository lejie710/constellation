"""The raw inputs: what was downloaded, and proof that it has not changed since.

Three files in ``data/raw`` describe the rest of that folder:

``sources.json``
    Written by hand, once per download: the address, the time, the response
    status and the size the server reported. These facts cannot be computed,
    but where the response headers were saved beside a file they can be
    checked: the status must be the one on the first line of the headers and
    the time must be the server's ``Date`` line.
``SHA256SUMS``
    Written by ``python -m pipeline raw --record``: the SHA-256 of every file.
    It is in the format of the ``sha256sum`` tool, so it can be checked without
    this code: ``cd data/raw && sha256sum -c SHA256SUMS``.
``PROVENANCE.md``
    Written by the same command from the two files above, for people to read.

Rule: a raw file is never edited. ``check`` fails when a file is missing, is
not listed, has a different size than the server reported, has a different
SHA-256 than recorded, was recorded with a status or time its saved headers do
not show, or when ``PROVENANCE.md`` no longer says what the other two files say.
"""

import json
import re
from email.utils import parsedate_to_datetime
from pathlib import Path

from . import files, paths

DESCRIBING = {"sources.json", "SHA256SUMS", "PROVENANCE.md"}


def load_sources(root: Path) -> dict:
    with open(root / paths.RAW_SOURCES, encoding="utf-8") as handle:
        return json.load(handle)


def files_on_disk(root: Path) -> list[str]:
    """Every file under data/raw except the generated two, as sorted relative paths."""
    raw = root / paths.RAW_DIR
    found = []
    for path in raw.rglob("*"):
        if path.is_file():
            relative = path.relative_to(raw).as_posix()
            if relative not in {"SHA256SUMS", "PROVENANCE.md"}:
                found.append(relative)
    return sorted(found)


def listed_files(sources: dict) -> list[str]:
    """Every file sources.json speaks of, plus sources.json itself."""
    listed = {"sources.json"}
    for entry in sources["files"]:
        listed.add(entry["path"])
        if entry.get("response_headers"):
            listed.add(entry["response_headers"])
    return sorted(listed)


def render_sums(root: Path, names: list[str]) -> str:
    raw = root / paths.RAW_DIR
    return "".join(f"{files.sha256_file(raw / name)}  {name}\n" for name in names)


def parse_sums(text: str) -> dict[str, str]:
    sums = {}
    for line in text.splitlines():
        digest, name = line.split("  ", 1)
        sums[name] = digest
    return sums


def reported_length(headers_text: str) -> int | None:
    """The Content-Length line of a saved response header, if there is one."""
    match = re.search(r"(?im)^content-length:\s*(\d+)\s*$", headers_text)
    return int(match.group(1)) if match else None


def reported_status(headers_text: str) -> int | None:
    """The status of the first line of a saved response header, such as ``HTTP/1.1 200 OK``."""
    match = re.match(r"HTTP/\S+\s+(\d{3})\b", headers_text)
    return int(match.group(1)) if match else None


def reported_date(headers_text: str) -> str | None:
    """The server's Date line of a saved response header, as ISO 8601 UTC."""
    match = re.search(r"(?im)^date:\s*(.+?)\s*$", headers_text)
    if not match:
        return None
    return parsedate_to_datetime(match.group(1)).strftime("%Y-%m-%dT%H:%M:%SZ")


def render_provenance(sources: dict, sums: dict[str, str]) -> str:
    lines = [
        "# Raw inputs: what was downloaded, from where and when",
        "",
        "Written by `python -m pipeline raw --record` from `sources.json` and the files in this "
        "folder. Do not edit it by hand: `python -m pipeline raw --check` fails if it differs "
        "from what that command would write.",
        "",
        "Every file here is kept exactly as it was received. Times are UTC. Each address was "
        "requested with no key, no account and nothing in the request but the address.",
        "",
        "To check the files without this project's code: `cd data/raw && sha256sum -c SHA256SUMS`.",
        "",
    ]
    by_publisher: dict[str, list[dict]] = {}
    for entry in sources["files"]:
        by_publisher.setdefault(entry["publisher"], []).append(entry)
    for publisher in sorted(by_publisher):
        lines += [f"## {publisher}", ""]
        lines += [sources["publishers"][publisher]["terms"], ""]
        lines += [
            "| File | Address | Downloaded | Status | Bytes | SHA-256 | What it is |",
            "|---|---|---|---|---|---|---|",
        ]
        for entry in sorted(by_publisher[publisher], key=lambda item: item["path"]):
            lines.append(
                "| `{path}` | `{url}` | {when} | {status} | {size:,} | `{digest}` | {what} |".format(
                    path=entry["path"],
                    url=entry["url"],
                    when=entry["retrieved_utc"],
                    status=entry["http_status"],
                    size=entry["bytes"],
                    digest=sums[entry["path"]],
                    what=entry["what"],
                )
            )
        lines.append("")
        with_headers = [e for e in by_publisher[publisher] if e.get("response_headers")]
        if with_headers:
            lines += [
                "Response headers as received, saved beside the file: "
                + ", ".join(f"`{e['response_headers']}`" for e in with_headers)
                + ".",
                "",
            ]
        notes = [e for e in by_publisher[publisher] if e.get("note")]
        for entry in sorted(notes, key=lambda item: item["path"]):
            lines += [f"- `{entry['path']}`: {entry['note']}"]
        if notes:
            lines.append("")
    return "\n".join(lines).rstrip("\n") + "\n"


def record(root: Path) -> list[str]:
    """Writes SHA256SUMS and PROVENANCE.md. Returns the files written."""
    sources = load_sources(root)
    names = files_on_disk(root)
    sums_text = render_sums(root, names)
    files.write_text(root / paths.RAW_SUMS, sums_text)
    files.write_text(
        root / paths.RAW_PROVENANCE, render_provenance(sources, parse_sums(sums_text))
    )
    return [paths.RAW_SUMS, paths.RAW_PROVENANCE]


def check(root: Path) -> list[str]:
    """Returns every way the raw folder differs from its record; empty when it matches."""
    problems: list[str] = []
    raw = root / paths.RAW_DIR
    sources = load_sources(root)
    on_disk = files_on_disk(root)
    listed = listed_files(sources)

    for name in sorted(set(listed) - set(on_disk)):
        problems.append(f"listed in sources.json but missing: {name}")
    for name in sorted(set(on_disk) - set(listed)):
        problems.append(f"present but not listed in sources.json: {name}")

    for entry in sources["files"]:
        path = raw / entry["path"]
        if not path.is_file():
            continue
        size = path.stat().st_size
        if size != entry["bytes"]:
            problems.append(
                f"{entry['path']}: {size} bytes on disk, {entry['bytes']} recorded at download"
            )
        headers = entry.get("response_headers")
        if headers and (raw / headers).is_file():
            headers_text = (raw / headers).read_text(encoding="utf-8")
            reported = reported_length(headers_text)
            if reported is not None and reported != size:
                problems.append(
                    f"{entry['path']}: {size} bytes on disk, the server reported {reported}"
                )
            status = reported_status(headers_text)
            if status != entry["http_status"]:
                problems.append(
                    f"{entry['path']}: status {entry['http_status']} recorded, "
                    f"the saved headers show {status}"
                )
            when = reported_date(headers_text)
            if when is not None and when != entry["retrieved_utc"]:
                problems.append(
                    f"{entry['path']}: downloaded {entry['retrieved_utc']} recorded, "
                    f"the saved headers show {when}"
                )

    sums_path = root / paths.RAW_SUMS
    if not sums_path.is_file():
        problems.append("SHA256SUMS is missing; run: python -m pipeline raw --record")
        return problems
    recorded = parse_sums(sums_path.read_text(encoding="utf-8"))
    for name in on_disk:
        if name not in recorded:
            problems.append(f"no SHA-256 recorded for {name}")
        elif files.sha256_file(raw / name) != recorded[name]:
            problems.append(f"SHA-256 differs from the recorded value: {name}")
    for name in sorted(set(recorded) - set(on_disk)):
        problems.append(f"SHA-256 recorded for a file that is not there: {name}")

    provenance_path = root / paths.RAW_PROVENANCE
    if not provenance_path.is_file():
        problems.append("PROVENANCE.md is missing; run: python -m pipeline raw --record")
    elif not problems:
        if provenance_path.read_bytes() != files.text_bytes(render_provenance(sources, recorded)):
            problems.append("PROVENANCE.md is out of date; run: python -m pipeline raw --record")
    return problems
