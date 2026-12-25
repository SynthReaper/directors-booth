"""Shared helpers for the Director's Booth offline pipeline."""
from __future__ import annotations

import json
import os
import re
import subprocess
import unicodedata
from pathlib import Path
from typing import Any

from dotenv import load_dotenv

# Use the OS native certificate store when available (fixes Windows TLS CA chains cleanly)
try:
    import truststore

    truststore.inject_into_ssl()
except ImportError:
    pass

REPO_ROOT = Path(__file__).resolve().parent.parent
WORK_DIR = REPO_ROOT / "pipeline" / "work"
RAW_DIR = REPO_ROOT / "pipeline" / "raw"
PUBLIC_SCENE = REPO_ROOT / "public" / "scene"
TAKES_DIR = PUBLIC_SCENE / "takes"

ALLOWED_EMOTIONS = ("happy", "sad", "angry", "fear", "confused", "whisper", "shout")
ALLOWED_SOUNDS = ("LAUGH", "CRY", "SIGH", "COUGH")
MAX_TTS_CHARS = 500
TARGET_LUFS = -16.0

_TAG_OPEN_RE = re.compile(r"<([a-z]+)>")
_TAG_CLOSE_RE = re.compile(r"</([a-z]+)>")
_TAG_ANY_RE = re.compile(r"</?([a-z]+)>|\[([A-Z]+)\]")


def load_local_env() -> None:
    env_local = REPO_ROOT / ".env.local"
    if env_local.exists():
        load_dotenv(env_local, override=False)


def ensure_dirs() -> None:
    for d in (WORK_DIR, RAW_DIR, PUBLIC_SCENE, TAKES_DIR, WORK_DIR / "takes"):
        d.mkdir(parents=True, exist_ok=True)


def redact_secrets(text: str) -> str:
    if not text:
        return text
    out = text
    for key in ("SARVAM_API_KEY", "SARVAM_TTS_MODEL", "SARVAM_TTS_BASE_URL"):
        val = os.environ.get(key, "").strip()
        if val and len(val) >= 4:
            out = out.replace(val, f"[REDACTED:{key}]")
    return out


def validate_balanced_emotion_tags(text: str) -> tuple[bool, list[str]]:
    """Validate emotion tags are allowlisted and properly balanced before stripping."""
    errors: list[str] = []
    stack: list[str] = []
    for match in re.finditer(r"<(/?)([a-zA-Z]+)>", text):
        is_close = match.group(1) == "/"
        name = match.group(2).lower()
        if name not in ALLOWED_EMOTIONS:
            errors.append(f"Disallowed emotion tag: <{'/' if is_close else ''}{name}>")
            continue
        if is_close:
            if not stack or stack[-1] != name:
                errors.append(f"Unmatched closing tag: </{name}>")
            else:
                stack.pop()
        else:
            stack.append(name)
    # Unclosed single emotion tag is allowed only if scoped to end-of-line in TTS,
    # unless multiple unclosed tags are stacked.
    if len(stack) > 1:
        errors.append(f"Multiple unclosed emotion tags: {stack}")
    return (len(errors) == 0, errors)


def strip_tags_and_punctuation(text: str) -> str:
    """Unicode NFC normalize, drop tags, replace punctuation with single space (preserving matras)."""
    norm = unicodedata.normalize("NFC", text)
    no_tags = _TAG_ANY_RE.sub(" ", norm)
    # Replace Unicode punctuation (category P*) with single space so Hindi matras (M*) stay intact
    # and unspaced dashes/ellipses never merge adjacent tokens.
    chars = [" " if unicodedata.category(ch).startswith("P") else ch for ch in no_tags]
    return " ".join("".join(chars).split())


def verify_words_unchanged(original: str, candidate: str) -> bool:
    return strip_tags_and_punctuation(original).split() == strip_tags_and_punctuation(candidate).split()


def compute_fit_ratio(take_duration: float, cue_duration: float) -> float:
    if cue_duration <= 0:
        return 0.0
    return round(take_duration / cue_duration, 3)


def parse_lufs_from_ffmpeg(stderr_text: str) -> float | None:
    """Parse integrated loudness (I: -xx.x LUFS) from ffmpeg ebur128 / loudnorm output."""
    json_match = re.search(r"\{\s*\"input_i\"\s*:.*?\}", stderr_text, re.DOTALL)
    if json_match:
        try:
            data = json.loads(json_match.group(0))
            return float(data["input_i"])
        except (ValueError, KeyError, json.JSONDecodeError):
            pass
    lufs_match = re.search(r"I:\s*(-?\d+(?:\.\d+)?)\s*LUFS", stderr_text)
    if lufs_match:
        return float(lufs_match.group(1))
    return None


def lufs_to_linear_gain(measured_lufs: float, target_lufs: float = TARGET_LUFS) -> float:
    """Convert LUFS delta to linear Web Audio gain multiplier, safely clamped."""
    delta_db = target_lufs - measured_lufs
    gain = 10.0 ** (delta_db / 20.0)
    return round(max(0.25, min(gain, 4.0)), 4)


def run_ffmpeg(args: list[str], check: bool = True) -> subprocess.CompletedProcess[str]:
    ffmpeg_bin = os.environ.get("FFMPEG_PATH", "ffmpeg")
    return subprocess.run(
        [ffmpeg_bin, *args],
        capture_output=True,
        text=True,
        check=check,
    )


def save_json(path: Path, payload: Any) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(json.dumps(payload, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")


def load_json(path: Path) -> Any:
    return json.loads(path.read_text(encoding="utf-8"))
