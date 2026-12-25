#!/usr/bin/env python3
"""
Zero-credit pre-flight estimator.
Prints exact request count & character count before running any paid TTS calls.
"""
from __future__ import annotations

from common import WORK_DIR, load_json


def main() -> None:
    lines_path = WORK_DIR / "lines_verified.json"
    if not lines_path.exists():
        print("Missing pipeline/work/lines_verified.json")
        return

    lines = load_json(lines_path)
    total_chars = sum(len(l["target"]) for l in lines)
    # 1 straight (take-0) + 3 directed takes per line
    takes_per_line = 4
    total_requests = len(lines) * takes_per_line
    total_tts_chars = total_chars * takes_per_line

    print(f"Scene cues:           {len(lines)}")
    print(f"Hindi chars (1 pass): {total_chars}")
    print(f"Full run (4 takes/cue): {total_requests} requests, ~{total_tts_chars} chars (with tags ~{total_tts_chars + 18 * total_requests} chars)")
    print(f"Audition-only (3 cues x 2 voices x 2 takes): 12 requests, ~420 chars")
    print("Recommended minimal budget strategy: run 05_takes.py ONLY on verified lines (skips cached WAVs automatically).")


if __name__ == "__main__":
    main()
