#!/usr/bin/env python3
"""
Stage 06: Quality checks, -16 LUFS single-gain normalization, RMS loudness
sparkline extraction, and transcoding local WAVs -> compact 128–160 kbps MP3
in public/scene/takes/.

Also computes directedGain (linear multiplier) stored in public/scene/lines.json
so Web Audio applies matched loudness to live /api/take retakes.
"""
from __future__ import annotations

import math
import re
import struct
import wave
from pathlib import Path

from common import (
    ALLOWED_EMOTIONS,
    ALLOWED_SOUNDS,
    PUBLIC_SCENE,
    TAKES_DIR,
    TARGET_LUFS,
    WORK_DIR,
    ensure_dirs,
    load_json,
    lufs_to_linear_gain,
    parse_lufs_from_ffmpeg,
    run_ffmpeg,
    save_json,
)

# Phrases that indicate TTS accidentally read an emotion or sound tag aloud.
TAG_LEAK_TERMS = tuple(ALLOWED_EMOTIONS) + tuple(s.lower() for s in ALLOWED_SOUNDS)


def detect_tag_leak(transcript: str) -> list[str]:
    """Flag any allowlisted emotion/sound tag names spoken aloud in a Saaras transcript."""
    if not transcript:
        return []
    lower = transcript.lower()
    found: list[str] = []
    for term in TAG_LEAK_TERMS:
        if re.search(rf"\b{re.escape(term)}\b", lower):
            found.append(term)
    return found


def detect_audio_issues(wav_path: Path) -> list[str]:
    """
    Inspect PCM16 WAV for common synthesis defects:
      - Empty or near-silent clip (RMS < 0.005)
      - Hard clipping (> 0.5% of samples at full scale >= 32760)
      - Excessive leading silence (> 0.45 s before speech onset)
    """
    issues: list[str] = []
    if not wav_path.exists():
        return ["missing_wav"]

    with wave.open(str(wav_path), "rb") as wf:
        sr = wf.getframerate() or 16000
        n_frames = wf.getnframes()
        n_ch = wf.getnchannels()
        if n_frames == 0:
            return ["empty_audio"]
        raw = wf.readframes(n_frames)

    samples = struct.unpack(f"<{len(raw) // 2}h", raw)
    mono = samples[0::n_ch] if n_ch > 1 else samples
    total = len(mono)
    if total == 0:
        return ["empty_audio"]

    mean_sq = sum(s * s for s in mono) / total
    rms = math.sqrt(mean_sq) / 32768.0
    if rms < 0.005:
        issues.append("near_silent")

    clipped = sum(1 for s in mono if abs(s) >= 32760)
    if clipped / total > 0.005:
        issues.append("clipped")

    threshold = 32768 * 0.02
    first_active = next((i for i, s in enumerate(mono) if abs(s) >= threshold), total)
    leading_sec = first_active / sr
    if leading_sec > 0.45 and rms >= 0.005:
        issues.append(f"leading_silence_{leading_sec:.2f}s")

    return issues


def compute_rms_envelope(wav_path: Path, bins: int = 60) -> list[float]:
    """Compute normalized 0..1 RMS loudness envelope from mono/stereo PCM16 WAV."""
    if not wav_path.exists():
        return [0.0] * bins
    with wave.open(str(wav_path), "rb") as wf:
        n_frames = wf.getnframes()
        n_ch = wf.getnchannels()
        if n_frames == 0:
            return [0.0] * bins
        raw = wf.readframes(n_frames)

    samples = struct.unpack(f"<{len(raw) // 2}h", raw)
    mono = samples[0::n_ch] if n_ch > 1 else samples
    chunk = max(1, len(mono) // bins)

    rms_vals: list[float] = []
    for i in range(bins):
        seg = mono[i * chunk : (i + 1) * chunk]
        if not seg:
            rms_vals.append(0.0)
            continue
        mean_sq = sum(s * s for s in seg) / len(seg)
        rms_vals.append(math.sqrt(mean_sq))

    peak = max(rms_vals) or 1.0
    return [round(v / peak, 3) for v in rms_vals]


def measure_lufs(audio_path: Path) -> float:
    proc = run_ffmpeg(
        [
            "-hide_banner", "-i", str(audio_path),
            "-af", f"loudnorm=I={TARGET_LUFS}:TP=-1.5:LRA=11:print_format=json",
            "-f", "null", "-",
        ],
        check=False,
    )
    measured = parse_lufs_from_ffmpeg(proc.stderr or "")
    return measured if measured is not None else TARGET_LUFS


def transcode_to_mp3(wav_path: Path, mp3_path: Path, bitrate: str = "128k") -> None:
    run_ffmpeg([
        "-y", "-i", str(wav_path),
        "-af", f"loudnorm=I={TARGET_LUFS}:TP=-1.5:LRA=11",
        "-ar", "44100", "-ac", "1", "-c:a", "libmp3lame", "-b:a", bitrate,
        str(mp3_path),
    ])


def main() -> None:
    ensure_dirs()
    meta_path = WORK_DIR / "takes_meta.json"
    if not meta_path.exists():
        raise FileNotFoundError(f"Run 05_takes.py first to create {meta_path}")

    takes_meta = load_json(meta_path)
    lufs_samples: list[float] = []
    for entry in takes_meta:
        for take in entry.get("takes", []):
            wav = Path(take["wav"])
            if not wav.exists():
                continue
            measured = measure_lufs(wav)
            lufs_samples.append(measured)
            issues = detect_audio_issues(wav)
            transcript = str(take.get("saarasTranscript", ""))
            leaks = detect_tag_leak(transcript)
            warnings = list(take.get("warnings", []))
            for issue in issues:
                warnings.append(f"audio:{issue}")
            for leak in leaks:
                warnings.append(f"tag_leak:{leak}")
            take["warnings"] = warnings
            take["audioIssues"] = issues
            take["tagLeaks"] = leaks
            mp3_out = TAKES_DIR / f"{entry['id']}_{take['id']}.mp3"
            transcode_to_mp3(wav, mp3_out, bitrate="128k")
            take["audioUrl"] = f"/scene/takes/{mp3_out.name}"
            take["envelope"] = compute_rms_envelope(wav)

    avg_lufs = sum(lufs_samples) / len(lufs_samples) if lufs_samples else TARGET_LUFS
    directed_gain = lufs_to_linear_gain(avg_lufs, TARGET_LUFS)
    save_json(WORK_DIR / "takes_checked.json", {"directedGain": directed_gain, "lines": takes_meta})
    print(f"Checked & transcoded takes to {TAKES_DIR} (directedGain={directed_gain}).")


if __name__ == "__main__":
    main()
