"""The byte rules of pipeline output: same input, same bytes, on every machine."""

import pytest

from pipeline import files


def test_csv_uses_line_feed_only_and_quotes_only_when_needed():
    data = files.csv_bytes(("id", "name"), [(1, "ALPHA"), (2, "BETA, GAMMA"), (3, 'SAY "HI"')])
    assert data == b'id,name\n1,ALPHA\n2,"BETA, GAMMA"\n3,"SAY ""HI"""\n'
    assert b"\r" not in data


def test_csv_refuses_a_row_of_the_wrong_width():
    with pytest.raises(ValueError):
        files.csv_bytes(("a", "b"), [(1,)])


def test_csv_refuses_a_float_because_its_digits_are_not_fixed():
    with pytest.raises(TypeError):
        files.csv_bytes(("a",), [(0.1,)])


def test_csv_refuses_a_line_break_inside_a_field():
    with pytest.raises(ValueError):
        files.csv_bytes(("a",), [("one\ntwo",)])


def test_json_sorts_keys_and_ends_with_one_newline():
    first = files.json_bytes({"b": 1, "a": {"d": [1, 2], "c": None}})
    second = files.json_bytes({"a": {"c": None, "d": [1, 2]}, "b": 1})
    assert first == second
    assert first == b'{\n  "a": {\n    "c": null,\n    "d": [\n      1,\n      2\n    ]\n  },\n  "b": 1\n}\n'


def test_json_is_ascii_and_refuses_not_a_number():
    assert files.json_bytes({"name": "café"}) == b'{\n  "name": "caf\\u00e9"\n}\n'
    with pytest.raises(ValueError):
        files.json_bytes({"x": float("nan")})


def test_text_refuses_a_carriage_return_and_a_missing_or_doubled_final_newline():
    assert files.text_bytes("one\ntwo\n") == b"one\ntwo\n"
    for bad in ("one\r\ntwo\n", "one", "one\n\n"):
        with pytest.raises(ValueError):
            files.text_bytes(bad)


def test_written_file_holds_exactly_the_bytes_and_hashes_the_same(tmp_path):
    path = tmp_path / "deep" / "out.csv"
    files.write_csv(path, ("a",), [("x",), ("y",)])
    assert path.read_bytes() == b"a\nx\ny\n"
    assert files.sha256_file(path) == files.sha256_bytes(b"a\nx\ny\n")
    # A published value, so the hash function itself is checked against the outside.
    assert (
        files.sha256_bytes(b"abc")
        == "ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad"
    )
