"""Where things are. Every path the pipeline touches is named here once."""

from pathlib import Path

REPO_ROOT = Path(__file__).resolve().parent.parent

RAW_DIR = "data/raw"
CODES_DIR = "data/codes"
SNAPSHOT_DIR = "data/snapshot"
SQL_DIR = "pipeline/sql"
EVIDENCE_DIR = "evidence/pipeline"
# Scratch space for the working database. Ignored by git, safe to delete.
BUILD_DIR = "build/pipeline"

RAW_SOURCES = "data/raw/sources.json"
RAW_SUMS = "data/raw/SHA256SUMS"
RAW_PROVENANCE = "data/raw/PROVENANCE.md"
