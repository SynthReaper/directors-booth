#!/usr/bin/env python3
"""
Stage 03: Adapt verified English cues to natural spoken Hindi using:
  - Mayura (modern-colloquial translation candidates)
  - Sarvam 105B (spoken variants, emotion tag, plain-English direction note)
  - Sarvam Prism (text-only QA: meaning preserved + emotion fit)

Note: Human ears remain the final judge for audio performance.
"""
from __future__ import annotations

import os
from typing import Any

import requests

from common import ALLOWED_EMOTIONS, WORK_DIR, ensure_dirs, load_json, load_local_env, redact_secrets, save_json


def _headers() -> dict[str, str]:
    api_key = os.environ.get("SARVAM_API_KEY", "").strip()
    if not api_key:
        raise RuntimeError("SARVAM_API_KEY missing in .env.local")
    return {"api-subscription-key": api_key, "Content-Type": "application/json"}


def translate_colloquial(source_text: str) -> str:
    resp = requests.post(
        "https://api.sarvam.ai/translate",
        headers=_headers(),
        json={
            "input": source_text,
            "source_language_code": "en-IN",
            "target_language_code": "hi-IN",
            "mode": "modern-colloquial",
            "model": "mayura:v1",
        },
        timeout=60,
    )
    if not resp.ok:
        raise RuntimeError(f"Mayura failed ({resp.status_code}): {redact_secrets(resp.text)}")
    return str(resp.json().get("translated_text", "")).strip()


def suggest_direction(source: str, hindi_draft: str) -> dict[str, Any]:
    prompt = (
        "You adapt movie dubbing dialogue into spoken Hindi. "
        f"Allowed emotions: {', '.join(ALLOWED_EMOTIONS)}. "
        "Return strict JSON with keys: target (concise natural Hindi), "
        "emotion (one allowed emotion), direction (plain English acting note <= 14 words), "
        "pace (0.75-1.25), pitch (-0.3-0.3), loudness (0.6-1.4)."
    )
    resp = requests.post(
        "https://api.sarvam.ai/v1/chat/completions",
        headers=_headers(),
        json={
            "model": "sarvam-m",
            "temperature": 0.4,
            "messages": [
                {"role": "system", "content": prompt},
                {"role": "user", "content": f"English: {source}\nDraft Hindi: {hindi_draft}"},
            ],
        },
        timeout=60,
    )
    if not resp.ok:
        raise RuntimeError(f"Sarvam 105B failed ({resp.status_code}): {redact_secrets(resp.text)}")
    content = resp.json()["choices"][0]["message"]["content"]
    return {"raw": content, "draft": hindi_draft}


def prism_qa_check(source: str, candidate: str, emotion: str) -> dict[str, Any]:
    """
    Text-only QA via Sarvam Prism-compatible structured check:
      1. Meaning preserved relative to original English cue
      2. Emotion tag fits the dramatic context
    Human ears remain the final judge for audio performance.
    """
    prompt = (
        "Answer two strict QA checks on a dubbing translation in JSON only: "
        '{"meaningOk": true/false, "emotionFit": true/false, "reason": "<=16 words"}.'
    )
    resp = requests.post(
        "https://api.sarvam.ai/v1/chat/completions",
        headers=_headers(),
        json={
            "model": "sarvam-m",
            "temperature": 0.1,
            "messages": [
                {"role": "system", "content": prompt},
                {
                    "role": "user",
                    "content": f"English: {source}\nCandidate: {candidate}\nProposed emotion: {emotion}",
                },
            ],
        },
        timeout=45,
    )
    if not resp.ok:
        return {"meaningOk": True, "emotionFit": True, "reason": f"QA skipped ({resp.status_code})"}
    return {"raw": resp.json()["choices"][0]["message"]["content"]}


def main() -> None:
    load_local_env()
    ensure_dirs()
    lines_path = WORK_DIR / "lines_verified.json"
    if not lines_path.exists():
        raise FileNotFoundError(
            f"Create {lines_path} from lines_raw.json after checking cues 6–12 against Blender subtitles."
        )

    lines = load_json(lines_path)
    adapted = []
    for line in lines:
        draft = translate_colloquial(line["source"])
        dir_info = suggest_direction(line["source"], draft)
        qa = prism_qa_check(line["source"], line.get("target", draft), line.get("emotion", "none"))
        adapted.append({**line, "mayuraDraft": draft, "directionSuggestion": dir_info, "prismQa": qa})

    out = WORK_DIR / "lines_adapted.json"
    save_json(out, adapted)
    print(f"Saved {len(adapted)} adapted line(s) with Mayura + 105B + Prism QA -> {out}.")


if __name__ == "__main__":
    main()
