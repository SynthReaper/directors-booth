import { describe, expect, it } from 'vitest';
import {
  clampControls,
  computeFitRatio,
  stripTagsAndPunctuation,
  validateBalancedEmotionTags,
  verifyWordsUnchanged,
} from '@/lib/guards';
import { buildQuotaCookie, readQuotaCookie } from '@/lib/rateLimit';
import { summarizeFeedback } from '@/lib/feedback';

describe('validateBalancedEmotionTags', () => {
  it('accepts balanced emotion tag and allowed sound tags', () => {
    const res = validateBalancedEmotionTags('[SIGH] <sad>तुम यहाँ क्यों आई हो?</sad>');
    expect(res.ok).toBe(true);
    expect(res.emotionCount).toBe(1);
    expect(res.soundCount).toBe(1);
  });

  it('rejects unmatched closing tag before stripping', () => {
    const res = validateBalancedEmotionTags('रुको मत </sad>');
    expect(res.ok).toBe(false);
    expect(res.errors[0]).toMatch(/Unmatched closing tag/);
  });

  it('rejects mismatched nesting', () => {
    const res = validateBalancedEmotionTags('<sad>सुनो</angry>');
    expect(res.ok).toBe(false);
  });

  it('rejects disallowed tags including lust', () => {
    const res = validateBalancedEmotionTags('<lust>hello</lust>');
    expect(res.ok).toBe(false);
    expect(res.errors[0]).toMatch(/Disallowed emotion tag/);
  });

  it('rejects more than 1 emotion tag or 2 sound tags', () => {
    expect(validateBalancedEmotionTags('<sad>अरे</sad> <angry>नहीं</angry>').ok).toBe(false);
    expect(validateBalancedEmotionTags('[SIGH] [CRY] [LAUGH] नहीं').ok).toBe(false);
  });
});

describe('Devanagari word-integrity guard', () => {
  it('replaces unspaced em-dash and ellipsis with single spaces instead of merging words', () => {
    expect(stripTagsAndPunctuation('शब्द—शब्द…रुको')).toBe('शब्द शब्द रुको');
    expect(verifyWordsUnchanged('शब्द शब्द रुको।', '<sad>शब्द—शब्द…रुको!</sad>')).toBe(true);
  });

  it('preserves Devanagari vowel marks (matras) under NFC normalization', () => {
    const original = 'मैं उसे ढूँढ रही हूँ।';
    const directed = '[SIGH] <whisper>मैं… उसे ढूँढ रही हूँ।</whisper>';
    expect(verifyWordsUnchanged(original, directed)).toBe(true);
  });

  it('rejects added or replaced Hindi words', () => {
    expect(verifyWordsUnchanged('यहाँ रुको।', '<angry>अब यहाँ रुको।</angry>')).toBe(false);
    expect(verifyWordsUnchanged('यहाँ रुको।', 'वहाँ रुको।')).toBe(false);
  });
});

describe('controls & fit ratio', () => {
  it('clamps pace, pitch, loudness to API bounds', () => {
    expect(clampControls({ pace: 5, pitch: -2, loudness: 0 })).toEqual({
      pace: 2.0,
      pitch: -0.5,
      loudness: 0.1,
    });
  });

  it('computes fit ratio safely', () => {
    expect(computeFitRatio(3.0, 3.0)).toBe(1.0);
    expect(computeFitRatio(3.3, 3.0)).toBe(1.1);
    expect(computeFitRatio(3.0, 0)).toBe(0);
  });
});

describe('HMAC quota cookie', () => {
  const secret = 'test-signing-secret-12345';

  it('round-trips valid signed cookie', () => {
    const raw = buildQuotaCookie(3, secret);
    const parsed = readQuotaCookie(raw, secret);
    expect(parsed.count).toBe(3);
  });

  it('rejects tampered cookie payloads', () => {
    const raw = buildQuotaCookie(5, secret);
    const tampered = `${raw.slice(0, -2)}xx`;
    expect(readQuotaCookie(tampered, secret).count).toBe(0);
  });

  it('rejects cookie signed with wrong secret', () => {
    const raw = buildQuotaCookie(4, secret);
    expect(readQuotaCookie(raw, 'different-secret').count).toBe(0);
  });
});

describe('summarizeFeedback', () => {
  it('aggregates failure counts by reason and emotion', () => {
    const summary = summarizeFeedback([
      { lineId: 'cue-06', takeId: 'take-1', emotion: 'sad', requestId: 'r1', reason: 'Emotion faded', timestamp: 't1' },
      { lineId: 'cue-08', takeId: 'take-2', emotion: 'sad', requestId: 'r2', reason: 'Tag read aloud', timestamp: 't2' },
      { lineId: 'cue-10', takeId: 'take-1', emotion: 'whisper', requestId: 'r3', reason: 'Emotion faded', timestamp: 't3' },
    ]);
    expect(summary.totalFlags).toBe(3);
    expect(summary.byReason).toEqual({ 'Emotion faded': 2, 'Tag read aloud': 1 });
    expect(summary.byEmotion).toEqual({ sad: 2, whisper: 1 });
  });
});
