#!/usr/bin/env python3
"""
Stage 05: Synthesize take-0 (untagged same-voice Straight baseline) plus 3 directed
takes per line using Sarvam's latest TTS model.

Reads SARVAM_TTS_MODEL, SARVAM_TTS_BASE_URL, SARVAM_API_KEY strictly from .env.local.
Strips model IDs and URLs from all saved metadata and error messages.
"""
from __future__ import annotations

import base64
import os
import time
from pathlib import Path
from typing import Any

import requests

from common import WORK_DIR, ensure_dirs, load_json, load_local_env, redact_secrets, save_json

DEFAULT_SPEAKERS = {
    "sintel": "roopa_hi_narration",
    "shaman": "ashok_hi_character",
}


def synthesize_tts(
    text: str,
    speaker: str,
    pace: float = 1.0,
    pitch: float = 0.0,
    loudness: float = 1.0,
    output_format: str = "wav",
) -> tuple[bytes, dict[str, Any]]:
    api_key = os.environ.get("SARVAM_API_KEY", "").strip()
    model = os.environ.get("SARVAM_TTS_MODEL", "").strip()
    base_url = os.environ.get("SARVAM_TTS_BASE_URL", "").strip().rstrip("/")

    if not api_key or not model or not base_url:
        raise RuntimeError("Missing SARVAM_API_KEY, SARVAM_TTS_MODEL, or SARVAM_TTS_BASE_URL in .env.local")

    endpoint = f"{base_url}/text-to-speech" if not base_url.endswith("/text-to-speech") else base_url
    payload = {
        "model": model,
        "text": text,
        "language_code": "hi-IN",
        "speaker": speaker,
        "pace": pace,
        "pitch": pitch,
        "loudness": loudness,
        "output_audio_codec": output_format,
    }
    headers = {"api-subscription-key": api_key, "Content-Type": "application/json"}

    t0 = time.monotonic()
    for attempt in range(2):
        resp = requests.post(endpoint, headers=headers, json=payload, timeout=90)
        if resp.status_code in (429, 503, 504) and attempt == 0:
            wait_s = min(int(resp.headers.get("Retry-After", "3")), 15)
            time.sleep(wait_s)
            continue
        if not resp.ok:
            raise RuntimeError(f"TTS call failed ({resp.status_code}): {redact_secrets(resp.text)}")
        data = resp.json()
        audios = data.get("audios") or []
        if not audios:
            raise RuntimeError("TTS response contained no audio payload")
        audio_bytes = base64.b64decode(audios[0])
        meta = {
            "requestId": redact_secrets(str(data.get("request_id", ""))),
            "warnings": [redact_secrets(str(w)) for w in data.get("warnings", [])],
            "latencyMs": int((time.monotonic() - t0) * 1000),
        }
        return audio_bytes, meta

    raise RuntimeError("TTS call exhausted retries")


def main() -> None:
    load_local_env()
    ensure_dirs()
    norm_path = WORK_DIR / "lines_norm.json"
    if not norm_path.exists():
        raise FileNotFoundError(f"Run 04_normalise.py first to create {norm_path}")

    lines = load_json(norm_path)
    out_meta: list[dict[str, Any]] = []
    takes_work = WORK_DIR / "takes"

    for line in lines:
        line_id = line["id"]
        speaker = line.get("speakerName") or DEFAULT_SPEAKERS[line["speaker"]]
        variants = line.get("takeSpecs") or [
            {"id": "take-0", "label": "Straight (no tags)", "text": line["target"], "emotion": "none", "pace": 1.0, "pitch": 0.0, "loudness": 1.0},
        ]
        line_meta = []
        for spec in variants:
            wav_path: Path = takes_work / f"{line_id}_{spec['id']}.wav"
            if wav_path.exists():
                print(f"Skipping cached {wav_path.name}")
                continue
            audio_bytes, meta = synthesize_tts(
                text=spec["text"],
                speaker=speaker,
                pace=spec["pace"],
                pitch=spec["pitch"],
                loudness=spec["loudness"],
                output_format="wav",
            )
            wav_path.write_bytes(audio_bytes)
            line_meta.append({**spec, "wav": str(wav_path), **meta})
            print(f"Synthesized {wav_path.name} ({meta['latencyMs']} ms)")
        out_meta.append({"id": line_id, "takes": line_meta})

    save_json(WORK_DIR / "takes_meta.json", out_meta)
    print("Finished synthesizing takes (model ID redacted from metadata).")


if __name__ == "__main__":
    main()
