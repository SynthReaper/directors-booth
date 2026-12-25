#!/usr/bin/env python3
"""
Stage 01: Media extraction using ffmpeg -i (no ffprobe required).

Outputs:
  - public/scene/clip.mp4       (muted H.264, faststart, compact web bitrate)
  - public/scene/orig_en.mp3    (stereo original English mix, -16 LUFS, 128–160 kbps)
  - public/scene/bed.mp3        (5.1 center-channel dropped bed, -16 LUFS, 128–160 kbps)
  - pipeline/work/orig_vox.wav  (isolated center channel for RMS sparkline comparison)
"""
from __future__ import annotations

import argparse
import re
from pathlib import Path

from common import PUBLIC_SCENE, RAW_DIR, TARGET_LUFS, WORK_DIR, ensure_dirs, run_ffmpeg


def detect_surround_labels(source: Path) -> tuple[str, str]:
    """Parse ffmpeg -i output (no ffprobe needed) to detect BL/BR vs SL/SR layout."""
    proc = run_ffmpeg(["-hide_banner", "-i", str(source)], check=False)
    info = proc.stderr or ""
    if "5.1(side)" in info or re.search(r"\bSL\b", info):
        return ("SL", "SR")
    return ("BL", "BR")


def export_media(source: Path, start: str = "00:02:07", duration: int = 29, bitrate: str = "160k") -> None:
    ensure_dirs()
    if not source.exists():
        raise FileNotFoundError(
            f"Source video not found: {source}\n"
            f"Download Sintel 1080p 5.1 MKV (CC BY 3.0) from durian.blender.org into {RAW_DIR}"
        )

    left_rear, right_rear = detect_surround_labels(source)
    print(f"Detected 5.1 rear channels: {left_rear}, {right_rear}")

    clip_out = PUBLIC_SCENE / "clip.mp4"
    orig_en_out = PUBLIC_SCENE / "orig_en.mp3"
    bed_out = PUBLIC_SCENE / "bed.mp3"
    orig_vox_out = WORK_DIR / "orig_vox.wav"

    # 1. Muted compact H.264 clip with faststart for mobile Safari
    run_ffmpeg([
        "-y", "-ss", start, "-t", str(duration), "-i", str(source),
        "-an", "-c:v", "libx264", "-preset", "medium", "-crf", "24",
        "-pix_fmt", "yuv420p", "-movflags", "+faststart",
        str(clip_out),
    ])

    # 2. Original English stereo mix normalized to -16 LUFS (keeps Original track audible & matched)
    run_ffmpeg([
        "-y", "-ss", start, "-t", str(duration), "-i", str(source),
        "-map", "0:a:0",
        "-af", f"loudnorm=I={TARGET_LUFS}:TP=-1.5:LRA=11",
        "-ac", "2", "-ar", "44100", "-c:a", "libmp3lame", "-b:a", bitrate,
        str(orig_en_out),
    ])

    # 3. Background bed: prefer Blender's official studio Music & Effects stem (zero dialogue bleed!)
    me_stem = RAW_DIR / "sintel-m+e-st.flac"
    if me_stem.exists():
        print(f"Using official M+E stem for zero-bleed background bed: {me_stem.name}")
        run_ffmpeg([
            "-y", "-ss", start, "-t", str(duration), "-i", str(me_stem),
            "-af", f"loudnorm=I={TARGET_LUFS}:TP=-1.5:LRA=11",
            "-ac", "2", "-ar", "44100", "-c:a", "libmp3lame", "-b:a", bitrate,
            str(bed_out),
        ])
    else:
        pan_filter = f"pan=stereo|FL=FL+0.7*{left_rear}|FR=FR+0.7*{right_rear}"
        run_ffmpeg([
            "-y", "-ss", start, "-t", str(duration), "-i", str(source),
            "-map", "0:a:0",
            "-af", f"{pan_filter},loudnorm=I={TARGET_LUFS}:TP=-1.5:LRA=11",
            "-ar", "44100", "-c:a", "libmp3lame", "-b:a", bitrate,
            str(bed_out),
        ])

    # 4. Isolated center channel WAV (local only, for RMS sparklines & Saaras check)
    run_ffmpeg([
        "-y", "-ss", start, "-t", str(duration), "-i", str(source),
        "-map", "0:a:0", "-af", "pan=mono|c0=FC",
        "-ar", "16000", "-c:a", "pcm_s16le",
        str(orig_vox_out),
    ])

    print(f"Exported: {clip_out.name}, {orig_en_out.name}, {bed_out.name}, work/{orig_vox_out.name}")


def main() -> None:
    parser = argparse.ArgumentParser(description="Extract Sintel scene clip, orig_en.mp3, bed.mp3, orig_vox.wav")
    parser.add_argument("--input", type=Path, default=None)
    parser.add_argument("--start", default="00:02:07")
    parser.add_argument("--duration", type=int, default=29)
    parser.add_argument("--bitrate", default="160k")
    args = parser.parse_args()
    source = args.input
    if source is None:
        p1080 = RAW_DIR / "Sintel.2010.1080p.mkv"
        p720 = RAW_DIR / "Sintel.2010.720p.mkv"
        source = p1080 if p1080.exists() else p720
    export_media(source, args.start, args.duration, args.bitrate)


if __name__ == "__main__":
    main()
