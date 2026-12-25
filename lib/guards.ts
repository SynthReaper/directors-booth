import type { EmotionTag, SoundTag } from './types';

export const ALLOWED_EMOTIONS: readonly EmotionTag[] = [
  'happy',
  'sad',
  'angry',
  'fear',
  'confused',
  'whisper',
  'shout',
] as const;

export const ALLOWED_SOUNDS: readonly SoundTag[] = [
  'LAUGH',
  'CRY',
  'SIGH',
  'COUGH',
] as const;

export const MAX_TTS_CHARS = 500;
export const MAX_NOTE_CHARS = 120;

const EMOTION_SET = new Set<string>(ALLOWED_EMOTIONS);
const SOUND_SET = new Set<string>(ALLOWED_SOUNDS);

const EMOTION_TAG_RE = /<(\/?)([a-zA-Z]+)>/g;
const SOUND_TAG_RE = /\[([A-Za-z]+)\]/g;
const ANY_TAG_RE = /<\/?[a-zA-Z]+>|\[[A-Za-z]+\]/g;
const UNICODE_PUNCT_RE = /\p{P}+/gu;

export interface TagValidationResult {
  ok: boolean;
  errors: string[];
  emotionCount: number;
  soundCount: number;
}

/**
 * Validate emotion tags are allowlisted and properly balanced BEFORE stripping them.
 * Rejects mismatched nesting, stray closing tags, and unknown tags.
 */
export function validateBalancedEmotionTags(text: string): TagValidationResult {
  const errors: string[] = [];
  const stack: string[] = [];
  let emotionCount = 0;
  let soundCount = 0;

  for (const match of text.matchAll(EMOTION_TAG_RE)) {
    const isClose = match[1] === '/';
    const name = match[2].toLowerCase();

    if (!EMOTION_SET.has(name)) {
      errors.push(`Disallowed emotion tag: <${isClose ? '/' : ''}${name}>`);
      continue;
    }

    if (isClose) {
      if (stack.length === 0 || stack[stack.length - 1] !== name) {
        errors.push(`Unmatched closing tag: </${name}>`);
      } else {
        stack.pop();
      }
    } else {
      emotionCount += 1;
      stack.push(name);
    }
  }

  // Allow at most 1 unclosed emotion tag (implicitly scoped to sentence end),
  // but reject multiple stacked unclosed tags.
  if (stack.length > 1) {
    errors.push(`Multiple unclosed emotion tags: ${stack.join(', ')}`);
  }

  for (const match of text.matchAll(SOUND_TAG_RE)) {
    const name = match[1].toUpperCase();
    if (!SOUND_SET.has(name)) {
      errors.push(`Disallowed sound tag: [${match[1]}]`);
      continue;
    }
    soundCount += 1;
  }

  if (emotionCount > 1) {
    errors.push(`At most 1 emotion tag allowed per line (got ${emotionCount})`);
  }
  if (soundCount > 2) {
    errors.push(`At most 2 sound tags allowed per line (got ${soundCount})`);
  }
  if (text.length > MAX_TTS_CHARS) {
    errors.push(`Text exceeds ${MAX_TTS_CHARS} characters (got ${text.length})`);
  }

  return {
    ok: errors.length === 0,
    errors,
    emotionCount,
    soundCount,
  };
}

/**
 * Unicode NFC-normalize, strip allowed tags, and replace Unicode punctuation (\p{P})
 * with a SINGLE SPACE so:
 *   1. Devanagari vowel marks (\p{M}) stay completely intact.
 *   2. Unspaced dashes or ellipses (e.g., शब्द—शब्द) never merge adjacent words.
 */
export function stripTagsAndPunctuation(text: string): string {
  const nfc = text.normalize('NFC');
  const withoutTags = nfc.replace(ANY_TAG_RE, ' ');
  const withoutPunct = withoutTags.replace(UNICODE_PUNCT_RE, ' ');
  return withoutPunct.trim().replace(/\s+/g, ' ');
}

export function verifyWordsUnchanged(original: string, candidate: string): boolean {
  const a = stripTagsAndPunctuation(original).split(' ').filter(Boolean);
  const b = stripTagsAndPunctuation(candidate).split(' ').filter(Boolean);
  if (a.length !== b.length) return false;
  return a.every((token, idx) => token === b[idx]);
}

export function clampControls(input: {
  pace: number;
  pitch: number;
  loudness: number;
}): { pace: number; pitch: number; loudness: number } {
  const clamp = (v: number, lo: number, hi: number, fallback: number) =>
    Number.isFinite(v) ? Math.min(hi, Math.max(lo, Number(v.toFixed(2)))) : fallback;

  return {
    pace: clamp(input.pace, 0.5, 2.0, 1.0),
    pitch: clamp(input.pitch, -0.5, 0.5, 0.0),
    loudness: clamp(input.loudness, 0.1, 2.5, 1.0),
  };
}

export function computeFitRatio(takeDuration: number, cueDuration: number): number {
  if (!Number.isFinite(takeDuration) || !Number.isFinite(cueDuration) || cueDuration <= 0) {
    return 0;
  }
  return Number((takeDuration / cueDuration).toFixed(3));
}
