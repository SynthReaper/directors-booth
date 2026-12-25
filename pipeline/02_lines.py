#!/usr/bin/env python3
"""
Stage 02: Extract draft dialogue cues using Saaras STT (diarization enabled)
for manual alignment against Blender's English subtitle cues 6–12.
"""
from __future__ import annotations

import os
from pathlib import Path

import requests

from common import WORK_DIR, ensure_dirs, load_local_env, redact_secrets, save_json


def run_saaras_transcribe(audio_path: Path) -> dict:
    api_key = os.environ.get("SARVAM_API_KEY", "").strip()
    if not api_key:
        raise RuntimeError("SARVAM_API_KEY missing in .env.local")
    with audio_path.open("rb") as fh:
        resp = requests.post(
            "https://api.sarvam.ai/speech-to-text",
            headers={"api-subscription-key": api_key},
            files={"file": (audio_path.name, fh, "audio/wav")},
            data={"model": "saaras:v2.5", "language_code": "en-IN", "with_timestamps": "true"},
            timeout=90,
        )
    if not resp.ok:
        raise RuntimeError(f"Saaras STT failed ({resp.status_code}): {redact_secrets(resp.text)}")
    return resp.json()


def main() -> None:
    load_local_env()
    ensure_dirs()
    orig_vox = WORK_DIR / "orig_vox.wav"
    if not orig_vox.exists():
        raise FileNotFoundError(f"Run 01_media.py first to produce {orig_vox}")

    result = run_saaras_transcribe(orig_vox)
    out = WORK_DIR / "lines_raw.json"
    save_json(out, result)
    print(f"Saved Saaras draft transcript to {out}. Verify speaker labels & timings against Sintel cues 6–12.")


if __name__ == "__main__":
    main()
