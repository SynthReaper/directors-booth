import { NextResponse } from 'next/server';
import linesManifest from '@/public/scene/lines.json';
import { hasLiveTtsConfig, serverEnv } from '@/lib/env';
import {
  MAX_NOTE_CHARS,
  validateBalancedEmotionTags,
  verifyWordsUnchanged,
} from '@/lib/guards';
import { callDirectorLlm, redactSecrets } from '@/lib/sarvam';
import type { DirectRequest, SceneManifest } from '@/lib/types';

export const maxDuration = 60;

export async function POST(request: Request) {
  if (!hasLiveTtsConfig() || !serverEnv.apiKey) {
    return NextResponse.json(
      { error: 'Live retakes are disabled. Pre-rendered takes remain playable.' },
      { status: 503 }
    );
  }

  let body: DirectRequest;
  try {
    body = (await request.json()) as DirectRequest;
  } catch {
    return NextResponse.json({ error: 'Invalid JSON request body.' }, { status: 400 });
  }

  const note = String(body.note ?? '').trim();
  if (!note || note.length > MAX_NOTE_CHARS) {
    return NextResponse.json(
      { error: `Director note must be 1–${MAX_NOTE_CHARS} characters.` },
      { status: 400 }
    );
  }

  const manifest = linesManifest as SceneManifest;
  const line = manifest.lines.find((l) => l.id === body.lineId);
  if (!line) {
    return NextResponse.json({ error: 'Unknown lineId.' }, { status: 404 });
  }

  try {
    const result = await callDirectorLlm(body, line.source, line.target);

    const tagCheck = validateBalancedEmotionTags(result.tagged_text);
    if (!tagCheck.ok) {
      return NextResponse.json(
        { error: 'Generated tags violated safety rules.', details: tagCheck.errors },
        { status: 400 }
      );
    }

    if (!verifyWordsUnchanged(line.target, result.tagged_text)) {
      return NextResponse.json(
        { error: 'Model altered dialogue words beyond punctuation/tags. Retake rejected.' },
        { status: 400 }
      );
    }

    return NextResponse.json(result);
  } catch (err) {
    const message = err instanceof Error ? redactSecrets(err.message) : 'Director request failed.';
    return NextResponse.json({ error: message }, { status: 502 });
  }
}
