#!/usr/bin/env python3
"""
Zero-credit pre-flight readiness check for Director's Booth.

Verifies before spending any API credits:
  1. ffmpeg is installed on PATH
  2. Required public scene media exists (clip.mp4, orig_en.mp3, bed.mp3)
  3. .env.local contains non-empty keys (without printing secret values)
  4. Verified cues pass NFC / balanced-tag / 500-char guardrails
  5. Prints exact TTS character budget
"""
from __future__ import annotations

import os
import shutil
import sys

from common import (
    MAX_TTS_CHARS,
    PUBLIC_SCENE,
    WORK_DIR,
    load_json,
    load_local_env,
    validate_balanced_emotion_tags,
)

REQUIRED_MEDIA = ("clip.mp4", "orig_en.mp3", "bed.mp3", "lines.json")
REQUIRED_ENV = ("SARVAM_API_KEY", "SARVAM_TTS_MODEL", "SARVAM_TTS_BASE_URL")


def check_media() -> list[str]:
    missing: list[str] = []
    for name in REQUIRED_MEDIA:
        if not (PUBLIC_SCENE / name).exists():
            missing.append(name)
    return missing


def check_lines() -> tuple[int, int, list[str]]:
    path = WORK_DIR / "lines_verified.json"
    if not path.exists():
        return (0, 0, ["Missing pipeline/work/lines_verified.json"])
    lines = load_json(path)
    errors: list[str] = []
    total_chars = 0
    for line in lines:
        text = str(line.get("target", ""))
        total_chars += len(text)
        ok, tag_errors = validate_balanced_emotion_tags(text)
        if not ok:
            errors.append(f"{line.get('id')}: {tag_errors}")
        if len(text) > MAX_TTS_CHARS:
            errors.append(f"{line.get('id')}: exceeds {MAX_TTS_CHARS} chars")
    return (len(lines), total_chars, errors)


def main() -> int:
    load_local_env()
    failed = False

    ffmpeg_ok = shutil.which(os.environ.get("FFMPEG_PATH", "ffmpeg")) is not None
    print(f"[{'OK' if ffmpeg_ok else 'FAIL'}] ffmpeg on PATH")
    if not ffmpeg_ok:
        failed = True

    missing_media = check_media()
    print(f"[{'OK' if not missing_media else 'FAIL'}] public/scene media: {'complete' if not missing_media else missing_media}")
    if missing_media:
        failed = True

    env_status = {k: bool(os.environ.get(k, "").strip()) for k in REQUIRED_ENV}
    for key, present in env_status.items():
        print(f"[{'OK' if present else 'WARN'}] .env.local {key}: {'set' if present else 'missing'}")

    n_lines, total_chars, line_errors = check_lines()
    if line_errors:
        print(f"[FAIL] lines_verified.json: {line_errors}")
        failed = True
    else:
        print(f"[OK] lines_verified.json: {n_lines} cues, {total_chars} Hindi chars (4 takes/cue ~{total_chars * 4} raw chars)")

    return 1 if failed else 0


if __name__ == "__main__":
    raise SystemExit(main())
