#!/usr/bin/env python3
"""
Day-1 Go/No-Go Voice Audition Script.

Tests preview TTS access (catches 422 not-enabled immediately) and generates
untagged (take-0) vs directed pairs across candidate voices for Sintel & Shaman.
All outputs stay in gitignored pipeline/work/audition/.
"""
from __future__ import annotations

import argparse
from pathlib import Path

from common import WORK_DIR, ensure_dirs, load_local_env, save_json
from importlib import import_module

SHAMAN_CANDIDATES = ["ashok_hi_character", "girish_hi_devotional", "anand_hi_documentary"]
SINTEL_CANDIDATES = ["roopa_hi_narration", "sanchita_enhi_companion", "ritu_hi_conversation"]

AUDITION_LINES = [
    {
        "id": "aud-01",
        "speaker": "sintel",
        "plain": "मैं उसे हर जगह ढूँढती रही, पर कोई नहीं मिला।",
        "directed": "[SIGH] <sad>मैं उसे… हर जगह ढूँढती रही, पर कोई नहीं मिला।</sad>",
        "pace": 0.9,
        "pitch": -0.08,
        "loudness": 0.9,
    },
    {
        "id": "aud-02",
        "speaker": "shaman",
        "plain": "तुम नहीं जानती कि तुम किस चीज़ की तलाश कर रही हो।",
        "directed": "<whisper>तुम नहीं जानती… कि तुम किस चीज़ की तलाश कर रही हो।</whisper>",
        "pace": 0.92,
        "pitch": -0.1,
        "loudness": 0.85,
    },
    {
        "id": "aud-03",
        "speaker": "sintel",
        "plain": "मुझे परवाह नहीं, मैं फिर भी जाऊँगी।",
        "directed": "<angry>मुझे परवाह नहीं! मैं फिर भी जाऊँगी।</angry>",
        "pace": 1.06,
        "pitch": 0.05,
        "loudness": 1.2,
    },
]


def main() -> None:
    parser = argparse.ArgumentParser(description="Run Day-1 voice audition pairs")
    parser.add_argument("--dry-run", action="store_true", help="Print audition plan without calling API")
    parser.add_argument("--limit-voices", type=int, default=3, help="Candidates per character to test")
    args = parser.parse_args()

    load_local_env()
    ensure_dirs()
    out_dir: Path = WORK_DIR / "audition"
    out_dir.mkdir(parents=True, exist_ok=True)

    takes_mod = import_module("05_takes")
    log = []

    for line in AUDITION_LINES:
        voices = (SINTEL_CANDIDATES if line["speaker"] == "sintel" else SHAMAN_CANDIDATES)[: args.limit_voices]
        for voice in voices:
            for kind in ("straight", "directed"):
                text = line["plain"] if kind == "straight" else line["directed"]
                pace = 1.0 if kind == "straight" else line["pace"]
                pitch = 0.0 if kind == "straight" else line["pitch"]
                loudness = 1.0 if kind == "straight" else line["loudness"]
                wav_path = out_dir / f"{line['id']}_{voice}_{kind}.wav"

                if args.dry_run:
                    print(f"[DRY RUN] {wav_path.name} -> {text}")
                    continue

                if wav_path.exists():
                    print(f"[SKIP cached] {wav_path.name}")
                    continue

                audio_bytes, meta = takes_mod.synthesize_tts(
                    text=text,
                    speaker=voice,
                    pace=pace,
                    pitch=pitch,
                    loudness=loudness,
                    output_format="wav",
                )
                wav_path.write_bytes(audio_bytes)
                log.append({"file": wav_path.name, "voice": voice, "kind": kind, **meta})
                print(f"[OK] {wav_path.name} ({meta['latencyMs']} ms)")

    if not args.dry_run:
        save_json(out_dir / "audition_log.json", log)
        print(f"Audition complete -> {out_dir}")


if __name__ == "__main__":
    main()
