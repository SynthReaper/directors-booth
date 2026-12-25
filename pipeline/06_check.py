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
import struct
import wave
from pathlib import Path

from common import (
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
