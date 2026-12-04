"""Pins the Python test tools and records their download.

    python tools/pin_python_tools.py

Reads ``requirements-dev.in`` (what is wanted, by exact version), asks pip
which archives that means, downloads each once, and writes

``requirements-dev.txt``
    every package with its exact version and SHA-256, for
    ``pip install --require-hashes``;
``evidence/downloads/python-packages.json``
    address, size, SHA-256 and time of each download.

Run it only when ``requirements-dev.in`` changes. The pipeline itself needs
none of these packages: they are test tools.
"""

import datetime
import hashlib
import json
import subprocess
import sys
import tempfile
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
WANTED = ROOT / "requirements-dev.in"
PINNED = ROOT / "requirements-dev.txt"
EVIDENCE = ROOT / "evidence" / "downloads" / "python-packages.json"


def pip(*args: str) -> None:
    subprocess.run(
        [sys.executable, "-m", "pip", "--disable-pip-version-check", *args], check=True, cwd=ROOT
    )


def main() -> int:
    with tempfile.TemporaryDirectory() as scratch:
        report_path = Path(scratch) / "report.json"
        archives = Path(scratch) / "archives"
        pip(
            "install", "--dry-run", "--ignore-installed", "--quiet",
            "--only-binary", ":all:", "--report", str(report_path), "-r", str(WANTED),
        )  # fmt: skip
        report = json.loads(report_path.read_text(encoding="utf-8"))
        items = sorted(
            (
                {
                    "name": item["metadata"]["name"].lower(),
                    "version": item["metadata"]["version"],
                    "url": item["download_info"]["url"],
                    "sha256": item["download_info"]["archive_info"]["hashes"]["sha256"],
                }
                for item in report["install"]
            ),
            key=lambda item: item["name"],
        )

        lines = [
            "# Written by tools/pin_python_tools.py from requirements-dev.in. Do not edit by hand.",
            "# Install with: pip install --require-hashes -r requirements-dev.txt",
        ]
        lines += [f"{i['name']}=={i['version']} --hash=sha256:{i['sha256']}" for i in items]
        PINNED.write_bytes(("\n".join(lines) + "\n").encode("utf-8"))

        pip(
            "download", "--quiet", "--no-deps", "--require-hashes", "--only-binary", ":all:",
            "-d", str(archives), "-r", str(PINNED),
        )  # fmt: skip
        by_hash = {
            hashlib.sha256(path.read_bytes()).hexdigest(): path for path in archives.iterdir()
        }
        for item in items:
            path = by_hash[item["sha256"]]
            item["file"] = path.name
            item["bytes"] = path.stat().st_size

    evidence = {
        "command": "python tools/pin_python_tools.py",
        "index": "https://pypi.org/simple",
        "python": sys.version.split()[0],
        "platform": sys.platform,
        "downloaded_utc": datetime.datetime.now(datetime.timezone.utc).strftime(
            "%Y-%m-%dT%H:%M:%SZ"
        ),
        "packages": items,
    }
    EVIDENCE.parent.mkdir(parents=True, exist_ok=True)
    EVIDENCE.write_bytes((json.dumps(evidence, indent=2) + "\n").encode("utf-8"))
    print(f"{len(items)} packages pinned -> requirements-dev.txt, {EVIDENCE.relative_to(ROOT)}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
