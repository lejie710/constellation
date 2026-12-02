"""Repeatability: the same raw files must give byte-identical output.

``python -m pipeline repeat`` runs the build twice, each time in a new Python
process with a different hash seed and into its own new temporary folder,
then compares the SHA-256 of every output file between the two runs and with
the snapshot in ``data/snapshot``. It writes what it found to
``evidence/pipeline/repeatability.md`` and ``.json`` and fails on any
difference. The tolerance is none: a pipeline either is repeatable or is not.

The evidence states when and on what it was measured, so unlike the snapshot
it is not byte-identical from run to run and ``check`` does not compare it.
"""

import os
import platform
import shutil
import sqlite3
import subprocess
import sys
import tempfile
from datetime import datetime, timezone
from pathlib import Path

from . import files, machine, paths

COMMAND = "python -m pipeline repeat"
HASH_SEEDS = ("1", "2")


def hashes(folder: Path) -> dict[str, dict]:
    result = {}
    if folder.is_dir():
        for path in sorted(folder.iterdir()):
            if path.is_file() and path.name != ".gitkeep":
                result[path.name] = {
                    "bytes": path.stat().st_size,
                    "sha256": files.sha256_file(path),
                }
    return result


def run_once(root: Path, folder: Path, seed: str) -> tuple[int, str]:
    """One build in a fresh interpreter, writing the snapshot into ``folder``."""
    environment = dict(os.environ, PYTHONHASHSEED=seed)
    done = subprocess.run(
        [sys.executable, "-m", "pipeline", "--root", str(root), "build", "--into", str(folder)],
        cwd=root,
        env=environment,
        capture_output=True,
        text=True,
    )
    return done.returncode, (done.stdout + done.stderr).strip()


def run(root: Path) -> bool:
    folders = [Path(tempfile.mkdtemp(prefix=f"pipeline-repeat-{n}-")) for n in (1, 2)]
    try:
        runs = []
        for folder, seed in zip(folders, HASH_SEEDS):
            code, output = run_once(root, folder, seed)
            runs.append({"hash_seed": seed, "exit_status": code, "files": hashes(folder)})
            if code != 0:
                print(output)
    finally:
        for folder in folders:
            shutil.rmtree(folder, ignore_errors=True)
    committed = hashes(root / paths.SNAPSHOT_DIR)

    names = sorted(set(runs[0]["files"]) | set(runs[1]["files"]) | set(committed))
    rows = []
    for name in names:
        first = runs[0]["files"].get(name, {}).get("sha256")
        second = runs[1]["files"].get(name, {}).get("sha256")
        shipped = committed.get(name, {}).get("sha256")
        rows.append(
            {
                "file": name,
                "bytes": runs[0]["files"].get(name, {}).get("bytes"),
                "run_1_sha256": first,
                "run_2_sha256": second,
                "data_snapshot_sha256": shipped,
                "runs_identical": first is not None and first == second,
                "identical_to_data_snapshot": first is not None and first == shipped,
            }
        )
    both_ran = all(r["exit_status"] == 0 for r in runs)
    runs_identical = both_ran and bool(rows) and all(r["runs_identical"] for r in rows)
    same_as_shipped = runs_identical and all(r["identical_to_data_snapshot"] for r in rows)
    passed = runs_identical and same_as_shipped

    record = {
        "command": COMMAND,
        "measure": "Two runs on the same raw files give output files with identical SHA-256 "
        "hashes, with no difference allowed.",
        "measured_utc": datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ"),
        "system": machine.system_name(),
        "python": platform.python_version(),
        "sqlite": sqlite3.sqlite_version,
        "runs": [{"hash_seed": r["hash_seed"], "exit_status": r["exit_status"]} for r in runs],
        "files": rows,
        "files_compared": len(rows),
        "differences_between_runs": sum(not r["runs_identical"] for r in rows),
        "differences_from_data_snapshot": sum(not r["identical_to_data_snapshot"] for r in rows),
        "result": "pass" if passed else "miss",
        "not_shown_here": "A second operating system and another SQLite version: this run "
        "compares two runs on one machine in one working folder. The same command run in a "
        "clean copy of the repository is recorded in evidence/clean-copy/report.json.",
    }
    files.write_json(root / paths.EVIDENCE_DIR / "repeatability.json", record)

    lines = [
        "# Repeatability of the data pipeline",
        "",
        f"Written by `{COMMAND}`. It ran the build twice, each in a new Python process with a "
        "different hash seed and into its own new temporary folder, and compared the SHA-256 of "
        "every output file between the two runs and with `data/snapshot`.",
        "",
        "Declared before measuring: two runs on the same raw files give output files with "
        "identical SHA-256 hashes, with no difference allowed.",
        "",
        f"- Measured: {record['measured_utc']}",
        f"- System: {record['system']}; Python {record['python']}; SQLite {record['sqlite']}",
        f"- Exit status of the two runs: {runs[0]['exit_status']} and {runs[1]['exit_status']}",
        f"- Files compared: {record['files_compared']}",
        f"- Differences between the two runs: {record['differences_between_runs']}",
        f"- Differences from `data/snapshot`: {record['differences_from_data_snapshot']}",
        f"- Result: **{record['result']}**",
        "",
        "| File | Bytes | SHA-256, run 1 | Same in run 2 | Same in `data/snapshot` |",
        "|---|---|---|---|---|",
    ]
    for row in rows:
        size = "" if row["bytes"] is None else f"{row['bytes']:,}"
        lines.append(
            f"| `{row['file']}` | {size} | `{row['run_1_sha256']}` | "
            f"{'yes' if row['runs_identical'] else 'NO'} | "
            f"{'yes' if row['identical_to_data_snapshot'] else 'NO'} |"
        )
    lines += [
        "",
        "Not shown by this file: the same comparison on a second operating system or with "
        "another SQLite version. Both runs here were on one machine, from one working folder. "
        "The same command run in a clean copy of the repository, with the SHA-256 of each file "
        "it found, is recorded in `evidence/clean-copy/report.json`.",
    ]
    files.write_text(root / paths.EVIDENCE_DIR / "repeatability.md", "\n".join(lines) + "\n")

    for row in rows:
        if not (row["runs_identical"] and row["identical_to_data_snapshot"]):
            print(f"      differs: {row['file']}")
    print(f"wrote {paths.EVIDENCE_DIR}/repeatability.md")
    print(f"wrote {paths.EVIDENCE_DIR}/repeatability.json")
    return passed
