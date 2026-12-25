import { serverEnv } from './env';
import { ALLOWED_EMOTIONS, ALLOWED_SOUNDS, clampControls } from './guards';
import type { DirectRequest, DirectResponse, EmotionTag } from './types';

export function redactSecrets(input: string): string {
  if (!input) return input;
  let out = input;
  const secrets: Array<[string, string]> = [
    ['SARVAM_API_KEY', serverEnv.apiKey],
    ['SARVAM_TTS_MODEL', serverEnv.ttsModel],
    ['SARVAM_TTS_BASE_URL', serverEnv.ttsBaseUrl],
  ];
  for (const [label, value] of secrets) {
    if (value && value.length >= 4) {
      out = out.split(value).join(`[REDACTED:${label}]`);
    }
  }
  return out;
}

const DIRECTOR_SYSTEM_PROMPT = `You direct a voice actor. Change only delivery: tags, pace, pitch, loudness, punctuation.
Emotion tags: ${ALLOWED_EMOTIONS.map((e) => `<${e}>`).join(' ')}
Sound tags: ${ALLOWED_SOUNDS.map((s) => `[${s}]`).join(' ')}
At most one emotion and two sounds per sentence.
Never change, add or remove words. Return strict JSON matching:
{"emotion":"none|happy|sad|angry|fear|confused|whisper|shout","pace":1.0,"pitch":0.0,"loudness":1.0,"tagged_text":"...","explanation":"..."}
If the note asks for something these controls cannot do, say so in explanation.`;

export async function callDirectorLlm(
  req: DirectRequest,
  sourceLine: string,
  targetLine: string
): Promise<DirectResponse> {
  const resp = await fetch('https://api.sarvam.ai/v1/chat/completions', {
    method: 'POST',
    headers: {
      'api-subscription-key': serverEnv.apiKey,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      model: 'sarvam-m',
      temperature: 0.3,
      messages: [
        { role: 'system', content: DIRECTOR_SYSTEM_PROMPT },
        {
          role: 'user',
          content: JSON.stringify({
            english: sourceLine,
            hindi_line: targetLine,
            current: req.currentSettings,
            director_note: req.note,
          }),
        },
      ],
    }),
    signal: AbortSignal.timeout(45_000),
  });

  if (!resp.ok) {
    const body = redactSecrets(await resp.text());
    throw new Error(`Director LLM error (${resp.status}): ${body}`);
  }

  const json = (await resp.json()) as {
    choices?: Array<{ message?: { content?: string } }>;
  };
  const raw = json.choices?.[0]?.message?.content ?? '';
  const match = raw.match(/\{[\s\S]*\}/);
  if (!match) {
    throw new Error('Director model did not return valid JSON.');
  }

  const parsed = JSON.parse(match[0]) as Partial<DirectResponse>;
  const clamped = clampControls({
    pace: Number(parsed.pace ?? req.currentSettings.pace),
    pitch: Number(parsed.pitch ?? req.currentSettings.pitch),
    loudness: Number(parsed.loudness ?? req.currentSettings.loudness),
  });

  const emotionRaw = String(parsed.emotion ?? 'none').toLowerCase();
  const emotion: EmotionTag | 'none' = (ALLOWED_EMOTIONS as readonly string[]).includes(emotionRaw)
    ? (emotionRaw as EmotionTag)
    : 'none';

  return {
    emotion,
    ...clamped,
    tagged_text: String(parsed.tagged_text ?? targetLine),
    explanation: redactSecrets(String(parsed.explanation ?? 'Updated delivery controls.')),
  };
}

export interface SynthResult {
  audioBase64: string;
  mimeType: string;
  warnings: string[];
  requestId: string;
}

/**
 * Calls Sarvam's latest TTS model requesting MP3 output to stay safely under
 * Vercel's 4.5 MB serverless JSON response limit.
 */
export async function synthesizeLiveTake(params: {
  text: string;
  speaker: string;
  languageCode?: string;
  pace: number;
  pitch: number;
  loudness: number;
}): Promise<SynthResult> {
  const baseUrl = serverEnv.ttsBaseUrl;
  const endpoint = baseUrl.endsWith('/text-to-speech')
    ? baseUrl
    : `${baseUrl}/text-to-speech`;

  const body = JSON.stringify({
    model: serverEnv.ttsModel,
    text: params.text,
    language_code: params.languageCode ?? 'hi-IN',
    speaker: params.speaker,
    pace: params.pace,
    pitch: params.pitch,
    loudness: params.loudness,
    output_audio_codec: 'mp3',
  });

  for (let attempt = 0; attempt < 2; attempt += 1) {
    const resp = await fetch(endpoint, {
      method: 'POST',
      headers: {
        'api-subscription-key': serverEnv.apiKey,
        'Content-Type': 'application/json',
      },
      body,
      signal: AbortSignal.timeout(90_000),
    });

    if ((resp.status === 429 || resp.status === 503 || resp.status === 504) && attempt === 0) {
      const retryAfter = Number.parseInt(resp.headers.get('Retry-After') ?? '2', 10);
      const waitMs = Math.min(Number.isFinite(retryAfter) ? retryAfter * 1000 : 2000, 10_000);
      await new Promise((r) => setTimeout(r, waitMs));
      continue;
    }

    if (!resp.ok) {
      const errText = redactSecrets(await resp.text());
      const err = new Error(`TTS unavailable (${resp.status}): ${errText}`);
      (err as Error & { status?: number }).status = resp.status;
      throw err;
    }

    const json = (await resp.json()) as {
      audios?: string[];
      warnings?: string[];
      request_id?: string;
    };
    const audioBase64 = json.audios?.[0] ?? '';
    if (!audioBase64) {
      throw new Error('TTS returned no audio data.');
    }

    return {
      audioBase64,
      mimeType: 'audio/mpeg',
      warnings: (json.warnings ?? []).map((w) => redactSecrets(String(w))),
      requestId: redactSecrets(String(json.request_id ?? '')),
    };
  }

  throw new Error('TTS request exhausted retries.');
}
