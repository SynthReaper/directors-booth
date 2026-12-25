# Evaluation Protocol

This document defines how **Director's Booth** evaluates acting direction fairly before collecting listening votes.

## 1. Fair Baseline (No Confounding Voice Mismatch)

- **Straight (`take-0`):** Same catalog speaker voice from Sarvam's latest TTS model, identical Hindi words, **no emotion or sound tags**, default `pace: 1.0`, `pitch: 0.0`, `loudness: 1.0`.
- **Directed (`take-1..3`):** Same speaker voice and exact same Hindi words, varying delivery controls only (one emotion tag, optional sound tag, punctuation/pauses, `pace`, `pitch`, `loudness`).
- **Original (`orig_en.mp3`):** Original stereo English mix excerpted from *Sintel* (02:07–02:36).

## 2. Loudness & Mixing Control

- All three tracks are normalized to **`-16 LUFS`** so switching mid-sentence introduces zero volume bias.
- The 5.1 dialogue-stripped background bed (`bed.mp3`) applies a smooth **`-9 dB` ducking ramp** during active cues.
- Live `/api/take` retakes apply the stored `directedGain` linear multiplier from `public/scene/lines.json`.

## 3. Word-Integrity & Tag Safety

- Every candidate text is Unicode **NFC**-normalized.
- Opening/closing emotion tags are validated as balanced and allowlisted (7 emotions, 4 sounds) *before* stripping.
- Unicode punctuation (`\p{P}`) is replaced with a single space (`" "`) so Devanagari vowel marks (`\p{M}`) remain intact and unspaced dashes/ellipses never merge words.

## 4. Blind A/B Listening Protocol

- Listeners hear `Straight (take-0)` vs. `Directed` in **randomized order** (`A`/`B`) with labels hidden until after voting.
- Votes are stored locally in browser memory and exportable via **Copy Result Code** or the Inspector's JSON beta feedback report.
- Only real votes actually collected are reported; zero synthetic scores are generated.

## 5. Failure Taxonomy Logged for Sarvam Beta Feedback

For each attempted tag:
- `Tag read aloud`
- `Emotion faded`
- `Pronunciation miss`
- `Timing off`
- Latency, warnings, and redacted `requestId`
