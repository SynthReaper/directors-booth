#!/usr/bin/env python3
"""
Stage 08: Translate verified English cues across all 10 supported Indian languages
using Mayura (modern-colloquial mode) and save public/scene/translations.json.

Credit-safe by design:
  - Skips cached language/cue entries automatically
  - Supports --langs ta-IN,mr-IN to run only selected languages
  - Zero TTS credits spent here
"""
from __future__ import annotations

import argparse
import os

import requests

from common import PUBLIC_SCENE, WORK_DIR, ensure_dirs, load_json, load_local_env, redact_secrets, save_json

ALL_TARGET_LANGS = (
    "hi-IN",
    "mr-IN",
    "ta-IN",
    "te-IN",
    "kn-IN",
    "pa-IN",
    "bn-IN",
    "gu-IN",
    "ml-IN",
    "od-IN",
)


def translate_line(text: str, target_lang: str, api_key: str) -> str:
    resp = requests.post(
        "https://api.sarvam.ai/translate",
        headers={"api-subscription-key": api_key, "Content-Type": "application/json"},
        json={
            "input": text,
            "source_language_code": "en-IN",
            "target_language_code": target_lang,
            "mode": "modern-colloquial",
            "model": "mayura:v1",
        },
        timeout=60,
    )
    if not resp.ok:
        raise RuntimeError(f"Mayura ({target_lang}) failed ({resp.status_code}): {redact_secrets(resp.text)}")
    return str(resp.json().get("translated_text", "")).strip()


def main() -> None:
    parser = argparse.ArgumentParser(description="Translate Sintel cues across 10 Indian languages")
    parser.add_argument("--langs", default=",".join(ALL_TARGET_LANGS), help="Comma-separated language codes")
    parser.add_argument("--dry-run", action="store_true", help="Print plan without calling API")
    args = parser.parse_args()

    load_local_env()
    ensure_dirs()
    verified_path = WORK_DIR / "lines_verified.json"
    if not verified_path.exists():
        raise FileNotFoundError(f"Missing {verified_path}")

    lines = load_json(verified_path)
    out_path = PUBLIC_SCENE / "translations.json"
    pack: dict[str, dict[str, str]] = load_json(out_path) if out_path.exists() else {}
    target_langs = [code.strip() for code in args.langs.split(",") if code.strip()]

    if args.dry_run:
        pending = sum(
            1
            for lang in target_langs
            for line in lines
            if not pack.get(lang, {}).get(line["id"])
        )
        print(f"[DRY RUN] {len(target_langs)} languages x {len(lines)} cues -> {pending} pending translation(s).")
        return

    api_key = os.environ.get("SARVAM_API_KEY", "").strip()
    if not api_key:
        raise RuntimeError("SARVAM_API_KEY missing in .env.local")

    for lang in target_langs:
        bucket = pack.setdefault(lang, {})
        for line in lines:
            lid = line["id"]
            if bucket.get(lid):
                continue
            if lang == "hi-IN" and line.get("target"):
                bucket[lid] = line["target"]
                continue
            bucket[lid] = translate_line(line["source"], lang, api_key)
            print(f"[OK] {lang} {lid}")

    save_json(out_path, pack)
    print(f"Saved multi-language script pack -> {out_path}")


if __name__ == "__main__":
    main()
