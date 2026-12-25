from __future__ import annotations

import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / "pipeline"))
sys.path.insert(0, str(ROOT / "scripts"))

import common  # noqa: E402
import embargo_check  # noqa: E402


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
