#!/usr/bin/env python3
"""
Stage 07: Merge checked takes, RMS envelopes, and verified dialogue cues
into the final public/scene/lines.json with mediaReady=true.
"""
from __future__ import annotations

from importlib import import_module
from pathlib import Path

from common import PUBLIC_SCENE, WORK_DIR, compute_fit_ratio, ensure_dirs, load_json, save_json, verify_words_unchanged


def main() -> None:
    ensure_dirs()
    verified_path = WORK_DIR / "lines_verified.json"
    checked_path = WORK_DIR / "takes_checked.json"
    if not verified_path.exists() or not checked_path.exists():
        raise FileNotFoundError(
            "Both pipeline/work/lines_verified.json and pipeline/work/takes_checked.json are required."
        )

    check_mod = import_module("06_check")
    verified_lines = load_json(verified_path)
    checked_data = load_json(checked_path)
    takes_by_line = {entry["id"]: entry["takes"] for entry in checked_data.get("lines", [])}
    orig_env = check_mod.compute_rms_envelope(WORK_DIR / "orig_vox.wav", bins=60)

    duration = 29.0
    published_lines = []
    for line in verified_lines:
        line_id = line["id"]
        cue_dur = max(0.1, float(line["end"]) - float(line["start"]))
        start_bin = max(0, int((float(line["start"]) / duration) * len(orig_env)))
        end_bin = min(len(orig_env), max(start_bin + 4, int((float(line["end"]) / duration) * len(orig_env))))
        cue_env = orig_env[start_bin:end_bin] or orig_env[:12]

        built_takes = []
        for t in takes_by_line.get(line_id, []):
            t_dur = float(t.get("duration", cue_dur))
            built_takes.append({
                "id": t["id"],
                "label": t.get("label", t["id"]),
                "audioUrl": t.get("audioUrl", ""),
                "duration": round(t_dur, 3),
                "text": t.get("text", line["target"]),
                "emotion": t.get("emotion", "none"),
                "pace": t.get("pace", 1.0),
                "pitch": t.get("pitch", 0.0),
                "loudness": t.get("loudness", 1.0),
                "checks": {
                    "wordsOk": verify_words_unchanged(line["target"], t.get("text", line["target"])),
                    "fitRatio": compute_fit_ratio(t_dur, cue_dur),
                    "warnings": t.get("warnings", []),
                },
                "requestId": t.get("requestId", "offline"),
                "envelope": t.get("envelope", []),
                "isBaseline": t["id"] == "take-0",
            })

        published_lines.append({
            "id": line_id,
            "cueNumber": int(line.get("cueNumber", 0)),
            "speaker": line["speaker"],
            "speakerVoice": line.get("speakerVoice", "roopa_hi_narration" if line["speaker"] == "sintel" else "ashok_hi_character"),
            "start": float(line["start"]),
            "end": float(line["end"]),
            "source": line["source"],
            "target": line["target"],
            "direction": line.get("direction", ""),
            "presets": line.get("presets", []),
            "origEnvelope": cue_env,
            "straightTakeId": "take-0",
            "pickedTakeId": line.get("pickedTakeId", built_takes[-1]["id"] if built_takes else "take-0"),
            "takes": built_takes,
        })

    clip_exists = (PUBLIC_SCENE / "clip.mp4").exists()
    orig_exists = (PUBLIC_SCENE / "orig_en.mp3").exists()
    bed_exists = (PUBLIC_SCENE / "bed.mp3").exists()

    manifest = {
        "sceneId": "sintel-0207-0236",
        "title": "Sintel — Shaman Scene (02:07–02:36)",
        "duration": duration,
        "videoUrl": "/scene/clip.mp4",
        "origEnUrl": "/scene/orig_en.mp3",
        "bedUrl": "/scene/bed.mp3",
        "directedGain": float(checked_data.get("directedGain", 1.0)),
        "creditLine": "Sintel © copyright Blender Foundation | durian.blender.org. CC BY 3.0. Excerpted and redubbed.",
        "licenseUrl": "https://creativecommons.org/licenses/by/3.0/",
        "mediaReady": bool(clip_exists and orig_exists and bed_exists and published_lines),
        "lines": published_lines,
    }
    out = PUBLIC_SCENE / "lines.json"
    save_json(out, manifest)
    print(f"Published {len(published_lines)} cue(s) -> {out} (mediaReady={manifest['mediaReady']})")


if __name__ == "__main__":
    main()
