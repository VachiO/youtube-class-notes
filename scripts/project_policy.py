"""Shared defaults for the project command-line tools."""
import json
from pathlib import Path


POLICY = json.loads(
    (Path(__file__).resolve().parents[1] / "data" / "project-policy.json").read_text(encoding="utf-8")
)
ACTIVE_SEMESTER = POLICY["activeSemester"]
