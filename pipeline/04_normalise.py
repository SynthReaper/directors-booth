#!/usr/bin/env python3
"""
Stage 04: Normalize Hindi scripts and enforce TTS guardrails before synthesis:
  - Unicode NFC normalization
  - Balanced emotion tags & allowlist check
  - Max 1 emotion + 2 sound tags per sentence
  - <= 500 characters including tags
"""
from __future__ import annotations

import re
import unicodedata

from common import (
    ALLOWED_SOUNDS,
    MAX_TTS_CHARS,
    WORK_DIR,
    ensure_dirs,
    load_json,
    save_json,
    validate_balanced_emotion_tags,
)


def normalize_take_text(text: str) -> tuple[str, list[str]]:
    clean = unicodedata.normalize("NFC", text).strip()
    issues: list[str] = []

    ok, tag_errors = validate_balanced_emotion_tags(clean)
    if not ok:
        issues.extend(tag_errors)

    sound_tags = re.findall(r"\[([A-Z]+)\]", clean)
    for tag in sound_tags:
        if tag not in ALLOWED_SOUNDS:
            issues.append(f"Disallowed sound tag: [{tag}]")
    if len(sound_tags) > 2:
        issues.append(f"Too many sound tags ({len(sound_tags)} > 2)")

    if len(clean) > MAX_TTS_CHARS:
        issues.append(f"Exceeds {MAX_TTS_CHARS} char limit ({len(clean)})")

    return clean, issues


def main() -> None:
    ensure_dirs()
    adapted_path = WORK_DIR / "lines_adapted.json"
    if not adapted_path.exists():
        raise FileNotFoundError(f"Run 03_adapt.py first to create {adapted_path}")

    lines = load_json(adapted_path)
    out_lines = []
    for line in lines:
        norm_target, issues = normalize_take_text(line.get("target", line.get("mayuraDraft", "")))
        if issues:
            raise ValueError(f"Line {line.get('id')} failed normalization: {issues}")
        out_lines.append({**line, "target": norm_target})

    out = WORK_DIR / "lines_norm.json"
    save_json(out, out_lines)
    print(f"Normalized {len(out_lines)} line(s) cleanly -> {out}")


if __name__ == "__main__":
    main()
