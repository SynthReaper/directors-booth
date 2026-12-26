import { NextResponse } from 'next/server';
import { serverEnv } from '@/lib/env';
import { redactSecrets } from '@/lib/sarvam';

export const maxDuration = 60;

/**
 * Voice-to-direction note route (Dictate / Saaras STT).
 * Directors can speak short acting notes ("softer, brief pause before the end")
 * directly into the Director's Note box instead of typing.
 */
export async function POST(request: Request) {
  if (!serverEnv.liveRetakeEnabled || !serverEnv.apiKey) {
    return NextResponse.json(
      { error: 'Voice dictation is disabled while live mode is off.' },
      { status: 503 }
    );
  }

  let formData: FormData;
  try {
    formData = await request.formData();
  } catch {
    return NextResponse.json({ error: 'Invalid multipart form data.' }, { status: 400 });
  }

  const audio = formData.get('file');
  if (!(audio instanceof Blob) || audio.size === 0) {
    return NextResponse.json({ error: 'Missing audio file.' }, { status: 400 });
  }
  if (audio.size > 4 * 1024 * 1024) {
    return NextResponse.json({ error: 'Audio note must be under 4 MB.' }, { status: 400 });
  }

  const languageCode = String(formData.get('language_code') ?? 'en-IN').trim();
  const outbound = new FormData();
  outbound.append('file', audio, 'direction-note.webm');
  outbound.append('model', 'saaras:v2.5');
  outbound.append('language_code', languageCode);

  try {
    const resp = await fetch('https://api.sarvam.ai/speech-to-text', {
      method: 'POST',
      headers: {
        'api-subscription-key': serverEnv.apiKey,
      },
      body: outbound,
      signal: AbortSignal.timeout(45_000),
    });

    if (!resp.ok) {
      const errText = redactSecrets(await resp.text());
      return NextResponse.json(
        { error: `Dictation failed (${resp.status}): ${errText}` },
        { status: resp.status >= 400 && resp.status < 600 ? resp.status : 502 }
      );
    }

    const data = (await resp.json()) as { transcript?: string; request_id?: string };
    return NextResponse.json({
      transcript: String(data.transcript ?? '').trim(),
      requestId: redactSecrets(String(data.request_id ?? '')),
    });
  } catch (err) {
    const message = err instanceof Error ? redactSecrets(err.message) : 'Dictation request failed.';
    return NextResponse.json({ error: message }, { status: 502 });
  }
}
