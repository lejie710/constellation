"""The raw inputs are recorded, and any change to them is noticed."""

import json

import pytest

from pipeline import paths, rawfiles


@pytest.fixture
def raw_root(tmp_path):
    """A small repository with two raw files, one of them with saved headers."""
    raw = tmp_path / paths.RAW_DIR
    (raw / "one").mkdir(parents=True)
    (raw / "one" / "a.csv").write_bytes(b"x,y\r\n1,2\r\n")
    (raw / "one" / "a.headers.txt").write_bytes(b"HTTP/1.1 200 OK\r\nContent-Length: 10\r\n\r\n")
    (raw / "b.bin").write_bytes(b"\x00\x01\x02")
    sources = {
        "schema_version": 1,
        "publishers": {"Publisher": {"terms": "Terms of the publisher."}},
        "files": [
            {
                "path": "one/a.csv",
                "publisher": "Publisher",
                "url": "https://example.org/a.csv",
                "retrieved_utc": "2026-01-01T00:00:00Z",
                "http_status": 200,
                "bytes": 10,
                "response_headers": "one/a.headers.txt",
                "what": "A table",
            },
            {
                "path": "b.bin",
                "publisher": "Publisher",
                "url": "https://example.org/b.bin",
                "retrieved_utc": "2026-01-01T00:00:01Z",
                "http_status": 200,
                "bytes": 3,
                "what": "Three bytes",
                "note": "A note.",
            },
        ],
    }
    (raw / "sources.json").write_text(json.dumps(sources), encoding="utf-8")
    rawfiles.record(tmp_path)
    return tmp_path


def test_a_recorded_folder_passes(raw_root):
    assert rawfiles.check(raw_root) == []


def test_recording_twice_writes_the_same_bytes(raw_root):
    before = [(raw_root / name).read_bytes() for name in (paths.RAW_SUMS, paths.RAW_PROVENANCE)]
    rawfiles.record(raw_root)
    after = [(raw_root / name).read_bytes() for name in (paths.RAW_SUMS, paths.RAW_PROVENANCE)]
    assert before == after


def test_the_sums_file_is_in_the_format_of_the_sha256sum_tool(raw_root):
    lines = (raw_root / paths.RAW_SUMS).read_text(encoding="utf-8").splitlines()
    assert [line.split("  ", 1)[1] for line in lines] == [
        "b.bin",
        "one/a.csv",
        "one/a.headers.txt",
        "sources.json",
    ]
    assert all(len(line.split("  ", 1)[0]) == 64 for line in lines)


def test_one_changed_byte_of_the_same_length_is_noticed(raw_root):
    (raw_root / paths.RAW_DIR / "one" / "a.csv").write_bytes(b"x,y\r\n1,3\r\n")
    assert rawfiles.check(raw_root) == ["SHA-256 differs from the recorded value: one/a.csv"]


def test_a_changed_size_is_noticed_against_the_record_and_the_saved_header(raw_root):
    (raw_root / paths.RAW_DIR / "one" / "a.csv").write_bytes(b"x,y\n1,2\n")
    problems = rawfiles.check(raw_root)
    assert "one/a.csv: 8 bytes on disk, 10 recorded at download" in problems
    assert "one/a.csv: 8 bytes on disk, the server reported 10" in problems


def test_a_file_nobody_listed_is_noticed(raw_root):
    (raw_root / paths.RAW_DIR / "stray.csv").write_bytes(b"?")
    problems = rawfiles.check(raw_root)
    assert "present but not listed in sources.json: stray.csv" in problems


def test_a_missing_file_is_noticed(raw_root):
    (raw_root / paths.RAW_DIR / "b.bin").unlink()
    problems = rawfiles.check(raw_root)
    assert "listed in sources.json but missing: b.bin" in problems


def test_an_edited_provenance_page_is_noticed(raw_root):
    page = raw_root / paths.RAW_PROVENANCE
    page.write_bytes(page.read_bytes().replace(b"A table", b"A better table"))
    assert rawfiles.check(raw_root) == [
        "PROVENANCE.md is out of date; run: python -m pipeline raw --record"
    ]


def test_the_provenance_page_states_address_time_size_and_hash(raw_root):
    page = (raw_root / paths.RAW_PROVENANCE).read_text(encoding="utf-8")
    sums = rawfiles.parse_sums((raw_root / paths.RAW_SUMS).read_text(encoding="utf-8"))
    assert "https://example.org/b.bin" in page
    assert "2026-01-01T00:00:01Z" in page
    assert sums["b.bin"] in page
    assert "Terms of the publisher." in page
    assert "- `b.bin`: A note." in page


def test_this_repository_matches_its_own_record():
    assert rawfiles.check(paths.REPO_ROOT) == []


def test_a_recorded_status_or_time_the_saved_headers_do_not_show_is_noticed(raw_root):
    raw = raw_root / paths.RAW_DIR
    (raw / "one" / "a.headers.txt").write_bytes(
        b"HTTP/1.1 206 Partial Content\r\nContent-Length: 10\r\n"
        b"Date: Thu, 01 Jan 2026 00:00:05 GMT\r\n\r\n"
    )
    rawfiles.record(raw_root)
    assert rawfiles.check(raw_root) == [
        "one/a.csv: status 200 recorded, the saved headers show 206",
        "one/a.csv: downloaded 2026-01-01T00:00:00Z recorded, "
        "the saved headers show 2026-01-01T00:00:05Z",
    ]


def test_saved_headers_that_agree_with_the_record_pass(raw_root):
    raw = raw_root / paths.RAW_DIR
    (raw / "one" / "a.headers.txt").write_bytes(
        b"HTTP/1.1 200 OK\r\nDate: Thu, 01 Jan 2026 00:00:00 GMT\r\n\r\n"
    )
    rawfiles.record(raw_root)
    assert rawfiles.check(raw_root) == []
