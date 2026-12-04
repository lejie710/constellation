"""Command line of the pipeline. Run from the repository root.

    python -m pipeline raw --check      the raw inputs match their record
    python -m pipeline raw --record     write SHA256SUMS and PROVENANCE.md (after a download)
    python -m pipeline codes --check    the code tables match the saved pages
    python -m pipeline codes --write    write the code tables
    python -m pipeline build            raw inputs in, snapshot and accounting out
    python -m pipeline check            everything a deployment needs, without writing
    python -m pipeline repeat           build twice, compare every output's SHA-256

Exit status: 0 when everything asked for was done and matches, 1 otherwise.
"""

import argparse
import sys
from pathlib import Path

from . import codes, paths, rawfiles, repeat, snapshot


def report(title: str, problems: list[str]) -> bool:
    if problems:
        print(f"FAIL  {title}")
        for problem in problems:
            print(f"      {problem}")
        return False
    print(f"ok    {title}")
    return True


def command_raw(root: Path, args: argparse.Namespace) -> bool:
    if args.record:
        for name in rawfiles.record(root):
            print(f"wrote {name}")
    return report("raw inputs match their record", rawfiles.check(root))


def command_codes(root: Path, args: argparse.Namespace) -> bool:
    if args.write:
        for name in codes.write(root):
            print(f"wrote {name}")
    return report("code tables match the saved pages", codes.check(root))


def build_snapshot(root: Path) -> snapshot.Build | None:
    """A fresh build in memory, or None after printing what stopped it."""
    try:
        return snapshot.build(root)
    except snapshot.BuildError as error:
        report(f"snapshot: {error.title}", error.problems or ["(no detail)"])
        return None


def command_build(root: Path, args: argparse.Namespace) -> bool:
    # A build never starts from inputs that differ from their record.
    if not report("raw inputs match their record", rawfiles.check(root)):
        return False
    if args.into is None:
        for name in codes.write(root):
            print(f"wrote {name}")
    built = build_snapshot(root)
    if built is None:
        return False
    if args.into is not None:
        # Only the snapshot, into a folder of the caller's choosing: used by `repeat`.
        snapshot.write_snapshot_to(args.into, built)
        print(f"wrote {len(built.snapshot)} snapshot files into {args.into}")
        return True
    for name in snapshot.write(root, built):
        print(f"wrote {name}")
    accounting = built.summary["accounting"]
    print(
        f"ok    element sets: {accounting['rows_read']:,} rows read, "
        f"{accounting['rows_kept']:,} kept, {accounting['unaccounted']} unaccounted"
    )
    return True


def command_check(root: Path, _args: argparse.Namespace) -> bool:
    passed = report("raw inputs match their record", rawfiles.check(root))
    passed = report("code tables match the saved pages", codes.check(root)) and passed
    if not passed:
        print("note  snapshot: NOT CHECKED, because the inputs do not match their record")
        return False
    built = build_snapshot(root)
    if built is None:
        return False
    return report(
        "snapshot and accounting are what a fresh build writes", snapshot.compare(root, built)
    )


def command_repeat(root: Path, _args: argparse.Namespace) -> bool:
    if not report("raw inputs match their record", rawfiles.check(root)):
        return False
    return report(
        "two builds give byte-identical output, equal to data/snapshot",
        [] if repeat.run(root) else ["see evidence/pipeline/repeatability.md"],
    )


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(prog="python -m pipeline", description=__doc__.splitlines()[0])
    parser.add_argument(
        "--root", type=Path, default=paths.REPO_ROOT, help="repository root (default: this one)"
    )
    commands = parser.add_subparsers(dest="command", required=True)

    raw = commands.add_parser("raw", help="check or record the raw inputs")
    mode = raw.add_mutually_exclusive_group(required=True)
    mode.add_argument("--check", action="store_true")
    mode.add_argument("--record", action="store_true")
    raw.set_defaults(run=command_raw)

    code_tables = commands.add_parser("codes", help="check or write the code tables")
    mode = code_tables.add_mutually_exclusive_group(required=True)
    mode.add_argument("--check", action="store_true")
    mode.add_argument("--write", action="store_true")
    code_tables.set_defaults(run=command_codes)

    build = commands.add_parser("build", help="raw inputs in, snapshot and accounting out")
    build.add_argument(
        "--into", type=Path, default=None, help="write only the snapshot, into this folder"
    )
    build.set_defaults(run=command_build)
    commands.add_parser("check", help="verify without writing").set_defaults(run=command_check)
    commands.add_parser("repeat", help="build twice and compare").set_defaults(run=command_repeat)

    args = parser.parse_args(argv)
    return 0 if args.run(args.root.resolve(), args) else 1


if __name__ == "__main__":
    sys.exit(main())
