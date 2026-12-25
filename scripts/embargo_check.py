#!/usr/bin/env python3
"""
Pre-push embargo scanner for Director's Booth.

Reads sensitive values from .env.local (never hardcoding them here),
explicitly skips empty/whitespace-only env vars, and scans:
  1. All tracked files in the working tree
  2. Git commit history (when inside a git repository)

Exits 0 if clean, 1 if any forbidden string is detected.
"""
from __future__ import annotations

import os
import subprocess
import sys
from pathlib import Path

SENSITIVE_KEYS = (
    "SARVAM_TTS_MODEL",
    "SARVAM_TTS_BASE_URL",
    "SARVAM_API_KEY",
    "COOKIE_SIGNING_SECRET",
    "UPSTASH_REDIS_REST_TOKEN",
)


def load_env_values(env_path: Path) -> dict[str, str]:
    values: dict[str, str] = {}
    if not env_path.exists():
        return values
    for raw_line in env_path.read_text(encoding="utf-8", errors="ignore").splitlines():
        line = raw_line.strip()
        if not line or line.startswith("#") or "=" not in line:
            continue
        key, val = line.split("=", 1)
        key = key.strip()
        val = val.strip().strip('"').strip("'")
        if key in SENSITIVE_KEYS and val:
            values[key] = val
    return values


PUBLIC_ORIGINS = {"https://api.sarvam.ai", "https://api.sarvam.ai/"}


def collect_forbidden_terms(env_path: Path) -> list[tuple[str, str]]:
    """Return (label, non-empty secret) pairs, skipping empty env vars and public origins."""
    merged: dict[str, str] = load_env_values(env_path)
    for key in SENSITIVE_KEYS:
        env_val = os.environ.get(key, "").strip()
        if env_val and key not in merged:
            merged[key] = env_val
    return [
        (k, v)
        for k, v in merged.items()
        if v and len(v) >= 4 and v.rstrip("/") not in PUBLIC_ORIGINS
    ]


def scan_working_tree(repo_root: Path, terms: list[tuple[str, str]]) -> list[str]:
    hits: list[str] = []
    try:
        proc = subprocess.run(
            ["git", "ls-files"],
            cwd=repo_root,
            capture_output=True,
            text=True,
            check=True,
        )
        files = [f.strip() for f in proc.stdout.splitlines() if f.strip()]
    except (subprocess.CalledProcessError, FileNotFoundError):
        return hits

    for rel in files:
        if rel.startswith("docs/private/") or rel == ".env.local":
            continue
        path = repo_root / rel
        if not path.is_file():
            continue
        try:
            content = path.read_text(encoding="utf-8", errors="ignore")
        except OSError:
            continue
        for key, secret in terms:
            if secret in content:
                hits.append(f"WORKTREE {rel}: matched {key}")
    return hits


def scan_git_history(repo_root: Path, terms: list[tuple[str, str]]) -> list[str]:
    hits: list[str] = []
    for key, secret in terms:
        try:
            proc = subprocess.run(
                ["git", "log", "--all", "-S", secret, "--format=%h"],
                cwd=repo_root,
                capture_output=True,
                text=True,
                check=False,
            )
            commits = [c.strip() for c in proc.stdout.splitlines() if c.strip()]
            if commits:
                hits.append(f"HISTORY matched {key} in commit(s): {', '.join(commits[:5])}")
        except FileNotFoundError:
            break
    return hits


def main() -> int:
    repo_root = Path(__file__).resolve().parent.parent
    terms = collect_forbidden_terms(repo_root / ".env.local")

    if not terms:
        print("embargo_check: no non-empty sensitive env vars found to scan (skipped cleanly).")
        return 0

    hits = scan_working_tree(repo_root, terms) + scan_git_history(repo_root, terms)
    if hits:
        print("embargo_check: FAILED — sensitive values detected:", file=sys.stderr)
        for hit in hits:
            print(f"  - {hit}", file=sys.stderr)
        return 1

    print(f"embargo_check: OK ({len(terms)} key(s) checked across tracked files & git history).")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
