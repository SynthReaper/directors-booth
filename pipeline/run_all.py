#!/usr/bin/env python3
"""Convenience runner for the full offline Director's Booth pipeline."""
from __future__ import annotations

import subprocess
import sys
from pathlib import Path

STAGES = [
    "01_media.py",
    "02_lines.py",
    "03_adapt.py",
    "04_normalise.py",
    "05_takes.py",
    "06_check.py",
    "07_publish.py",
]


def main() -> int:
    here = Path(__file__).resolve().parent
    for stage in STAGES:
        script = here / stage
        print(f"\n=== Running {stage} ===")
        res = subprocess.run([sys.executable, str(script)], check=False)
        if res.returncode != 0:
            print(f"Stopped at {stage} (exit {res.returncode}).", file=sys.stderr)
            return res.returncode
    print("\nAll pipeline stages finished cleanly.")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
