# Director's Booth

![Director's Booth — Cinema ADR Studio](public/booth-backdrop.jpg)

Straight dubbing gets the words across. **Director's Booth** lets you direct the performance, line by line, and hear the difference.

Built solo for the **Sarvam Year-End Hackathon** (Beta Testers track, Dec 25–30, 2026) by Aditya Goyal (`synthreaper`).

> **AI Voice Disclosure:** All Hindi dialogue takes are AI-generated using Sarvam's latest TTS model with catalog voices only. No voice cloning is used.

## What It Does

- **Three-way synced player (`Original · Straight · Directed`):** Switch mid-sentence between the original English mix, an untagged same-voice Hindi baseline (`take-0`), and the directed Hindi performance — all matched to `-16 LUFS` with background ducking.
- **Fair Blind A/B mode:** Plays two unlabelled versions (same voice, untagged vs. directed) in randomized order, lets listeners vote in one tap, and reveals the winner.
- **Line Board & Auditioning:** 7 timeline cues for *Sintel* (`02:07–02:36`, Sintel & Shaman). Audition `take-0` (Straight) plus 3 directed takes (`1–3`) per line using keyboard shortcuts (`Space`, `←/→`, `0–3`).
- **Director's Note Retake (Optional Live):** Turn plain-English notes into validated delivery controls (emotion tag, sound tags, pace, pitch, loudness, punctuation) without changing a single Hindi word. Offline presets continue working even with the API turned off.
- **Inspector & Beta Feedback Export:** Inspect exact applied settings, checks (`wordsOk`, `fitRatio`, warnings), redacted request IDs, flag misses, and download a JSON feedback report.

## Sarvam Products Used

| Product | Where It Runs | Role |
| --- | --- | --- |
| **Bulbul** (Sarvam's latest TTS model) | `pipeline/00_audition.py`, `pipeline/05_takes.py`, `app/api/take/route.ts` | Generates `take-0` (untagged same-voice baseline) and directed takes with emotion/sound tags, pace, pitch, and loudness |
| **Sarvam 105B** | `pipeline/03_adapt.py`, `lib/sarvam.ts`, `app/api/direct/route.ts` | Turns plain-English director notes into structured, word-safe delivery settings |
| **Saaras** | `pipeline/02_lines.py`, `pipeline/06_check.py` | Speech-to-text diarization, round-trip cue checks, and spoken tag-leak detection |
| **Dictate** | `app/api/dictate/route.ts`, `components/Booth.tsx` | Microphone button letting directors speak acting notes directly into the console |
| **Mayura / Sarvam Translate** | `pipeline/03_adapt.py`, `pipeline/08_translate_pack.py` | Modern-colloquial English → Hindi and 10-language dialogue adaptation (`/translate`) |
| **Sarvam Prism** | `pipeline/03_adapt.py` | Text-only QA checking meaning preservation and emotion fit (`prism_qa_check`) |

## Supported Indian Languages (10)

Compact language switcher in the top studio bar (`lib/languages.ts`) passing `language_code` and catalog voices through `/api/take`:

`hi-IN` (Hindi) · `mr-IN` (Marathi) · `ta-IN` (Tamil) · `te-IN` (Telugu) · `kn-IN` (Kannada) · `pa-IN` (Punjabi) · `bn-IN` (Bengali) · `gu-IN` (Gujarati) · `ml-IN` (Malayalam) · `od-IN` (Odia)

*(Pre-rendered Hindi scene media ships in `public/scene/`: `clip.mp4`, `-16 LUFS` `orig_en.mp3`, zero-bleed studio `bed.mp3`, verified cues 6–12, and RMS envelopes. Hindi directed takes + additional pre-rendered languages follow in the next update.)*

## Architecture

- **Offline Python pipeline (`pipeline/`):** Cuts *Sintel*, extracts `orig_en.mp3` and 5.1 center-drop `bed.mp3` (all normalized to `-16 LUFS`), adapts Hindi dialogue with Mayura + Sarvam 105B + Sarvam Prism (text-only QA), synthesizes `take-0` + 3 directed takes using Sarvam's latest TTS model, checks clips with Saaras, computes RMS loudness sparklines, and transcodes committed assets to compact 128–160 kbps `.mp3`.
- **Next.js Edit Suite (`app/`, `components/`, `lib/`):** Single-page `#0E0E10` studio with Web Audio single-clock sync (`video.currentTime`), lazy decoding of alternate takes, HMAC-signed `HttpOnly` cookie rate limiting, and secret-redacted API routes.

## Pipeline Stages

| Stage | Script | Output |
| --- | --- | --- |
| Cut clip, English mix & 5.1 bed | `pipeline/01_media.py` | `clip.mp4`, `orig_en.mp3`, `bed.mp3`, `work/orig_vox.wav` |
| Transcript, speakers & timings | `pipeline/02_lines.py` | `work/lines_raw.json` |
| Translation & text-only QA | `pipeline/03_adapt.py` | `work/lines_adapted.json` |
| Devanagari normalization & tag check | `pipeline/04_normalise.py` | `work/lines_norm.json` |
| Voice audition & take generation | `pipeline/05_takes.py` | `work/takes/*.wav`, `work/takes_meta.json` |
| Checks, `-16 LUFS`, RMS & MP3 export | `pipeline/06_check.py` | `public/scene/takes/*.mp3`, `public/scene/lines.json` |

## Local Setup

```bash
# 1. Install dependencies
npm install
pip install -r pipeline/requirements.txt

# 2. Configure local environment (never commit .env.local)
cp .env.example .env.local

# 3. Run checks & dev server
npx vitest run
python -m pytest tests/test_pipeline.py
python scripts/embargo_check.py
npm run dev
```

## Safety & Embargo Hygiene

- `docs/private/` and `.env.local` are excluded in `.gitignore`.
- Run `python scripts/embargo_check.py` before every push to verify no preview model ID or URL appears in the working tree or git history.
- Live retakes require `LIVE_RETAKE_ENABLED=true`, valid server-side credentials, and a `COOKIE_SIGNING_SECRET`. When disabled or unavailable, all pre-rendered presets remain playable.

## Known Limits

- Single 29-second scene (Hindi, 2 characters).
- Optional Hindi Rythmo Band is deferred post-MVP.
- Blind A/B votes and retakes live in browser memory with no database.

## Credits

Sintel © copyright Blender Foundation | [durian.blender.org](https://durian.blender.org). CC BY 3.0. Excerpted and redubbed. See [CREDITS.md](CREDITS.md).
