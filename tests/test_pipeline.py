from __future__ import annotations

import struct
import sys
import wave
from importlib import import_module
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / "pipeline"))
sys.path.insert(0, str(ROOT / "scripts"))

import common  # noqa: E402
import embargo_check  # noqa: E402

check_mod = import_module("06_check")


def test_strip_punctuation_preserves_devanagari_and_splits_em_dash():
    assert common.strip_tags_and_punctuation("<sad>शब्द—शब्द…रुको!</sad>") == "शब्द शब्द रुको"
    assert common.verify_words_unchanged("मैं उसे ढूँढ रही हूँ।", "[SIGH] <whisper>मैं… उसे ढूँढ रही हूँ।</whisper>")


def test_balanced_emotion_tags():
    ok, errs = common.validate_balanced_emotion_tags("<sad>सुनो…</sad>")
    assert ok and errs == []

    bad_ok, bad_errs = common.validate_balanced_emotion_tags("सुनो</sad>")
    assert not bad_ok and any("Unmatched" in e for e in bad_errs)

    disallowed_ok, _ = common.validate_balanced_emotion_tags("<lust>nope</lust>")
    assert not disallowed_ok


def test_lufs_to_linear_gain():
    assert common.lufs_to_linear_gain(-16.0, -16.0) == 1.0
    assert common.lufs_to_linear_gain(-22.0, -16.0) > 1.9
    assert common.lufs_to_linear_gain(-10.0, -16.0) < 0.6


def test_parse_lufs_json():
    stderr = 'Summary:\n{\n  "input_i" : "-18.42",\n  "input_tp" : "-1.2"\n}'
    assert common.parse_lufs_from_ffmpeg(stderr) == -18.42


def test_fit_ratio():
    assert common.compute_fit_ratio(2.9, 2.9) == 1.0
    assert common.compute_fit_ratio(2.9, 0.0) == 0.0


def test_embargo_check_skips_empty_env_vars(tmp_path: Path, monkeypatch):
    fake_env = tmp_path / ".env.local"
    fake_env.write_text(
        "SARVAM_API_KEY=\n"
        "SARVAM_TTS_MODEL=   \n"
        "SARVAM_TTS_BASE_URL=\"\"\n",
        encoding="utf-8",
    )
    for k in embargo_check.SENSITIVE_KEYS:
        monkeypatch.delenv(k, raising=False)
    terms = embargo_check.collect_forbidden_terms(fake_env)
    assert terms == []


def test_detect_tag_leak():
    assert check_mod.detect_tag_leak("whisper मैं यहाँ हूँ") == ["whisper"]
    assert check_mod.detect_tag_leak("sigh and laugh") == ["laugh", "sigh"]
    assert check_mod.detect_tag_leak("मैं किसी को ढूँढ रही हूँ।") == []


def test_detect_audio_issues(tmp_path: Path):
    def write_wav(name: str, samples: list[int], sr: int = 16000) -> Path:
        p = tmp_path / name
        with wave.open(str(p), "wb") as wf:
            wf.setnchannels(1)
            wf.setsampwidth(2)
            wf.setframerate(sr)
            wf.writeframes(struct.pack(f"<{len(samples)}h", *samples))
        return p

    silent = write_wav("silent.wav", [0] * 1600)
    assert "near_silent" in check_mod.detect_audio_issues(silent)

    clipped = write_wav("clipped.wav", [32767] * 800 + [5000] * 800)
    assert "clipped" in check_mod.detect_audio_issues(clipped)

    delayed = write_wav("delayed.wav", [0] * 9600 + [12000] * 6400)
    issues = check_mod.detect_audio_issues(delayed)
    assert any(i.startswith("leading_silence_") for i in issues)
