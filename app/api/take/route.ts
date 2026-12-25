import { NextResponse } from 'next/server';
import linesManifest from '@/public/scene/lines.json';
import { hasLiveTtsConfig, serverEnv } from '@/lib/env';
import {
  clampControls,
  validateBalancedEmotionTags,
  verifyWordsUnchanged,
} from '@/lib/guards';
import {
  TAKE_QUOTA_COOKIE,
  buildQuotaCookie,
  checkGlobalDailyCap,
  formatSetCookieHeader,
  readQuotaCookie,
} from '@/lib/rateLimit';
import { redactSecrets, synthesizeLiveTake } from '@/lib/sarvam';
import { getLanguageOption } from '@/lib/languages';
import type { SceneManifest } from '@/lib/types';

export const maxDuration = 120;

function extractCookie(header: string | null, name: string): string | undefined {
  if (!header) return undefined;
  for (const part of header.split(';')) {
    const [k, ...rest] = part.trim().split('=');
    if (k === name) return rest.join('=');
  }
  return undefined;
}

interface TakeRequestBody {
  lineId: string;
  languageCode?: string;
  emotion?: string;
  pace?: number;
  pitch?: number;
  loudness?: number;
  tagged_text: string;
}

export async function POST(request: Request) {
  if (!hasLiveTtsConfig()) {
    return NextResponse.json(
      { error: 'Live synthesis is currently off. All preset takes remain playable.' },
      { status: 503 }
    );
  }

  const secret = serverEnv.cookieSigningSecret;
  if (!secret) {
    return NextResponse.json(
      { error: 'Live synthesis cookie signing secret is not configured.' },
      { status: 503 }
    );
  }

  const quota = readQuotaCookie(
    extractCookie(request.headers.get('cookie'), TAKE_QUOTA_COOKIE),
    secret
  );
  if (quota.count >= serverEnv.sessionTakeCap) {
    return NextResponse.json(
      { error: `Visitor limit reached (${serverEnv.sessionTakeCap} live takes/day).` },
      { status: 429 }
    );
  }

  let body: TakeRequestBody;
  try {
    body = (await request.json()) as TakeRequestBody;
  } catch {
    return NextResponse.json({ error: 'Invalid JSON request body.' }, { status: 400 });
  }

  const manifest = linesManifest as SceneManifest;
  const line = manifest.lines.find((l) => l.id === body.lineId);
  if (!line) {
    return NextResponse.json({ error: 'Unknown lineId.' }, { status: 404 });
  }

  const taggedText = String(body.tagged_text ?? '').trim();
  const tagCheck = validateBalancedEmotionTags(taggedText);
  if (!tagCheck.ok) {
    return NextResponse.json(
      { error: 'Invalid delivery tags.', details: tagCheck.errors },
      { status: 400 }
    );
  }

  if (!verifyWordsUnchanged(line.target, taggedText)) {
    return NextResponse.json(
      { error: 'Words must exactly match the stored scene line.' },
      { status: 400 }
    );
  }

  const daily = await checkGlobalDailyCap();
  if (!daily.allowed) {
    return NextResponse.json(
      { error: 'Daily live retake budget reached. Presets remain available.' },
      { status: 429 }
    );
  }

  const controls = clampControls({
    pace: Number(body.pace ?? 1.0),
    pitch: Number(body.pitch ?? 0.0),
    loudness: Number(body.loudness ?? 1.0),
  });

  try {
    const lang = getLanguageOption(body.languageCode ?? 'hi-IN');
    const speaker =
      lang.code === 'hi-IN'
        ? line.speakerVoice
        : line.speaker === 'sintel'
          ? lang.sintelVoice
          : lang.shamanVoice;

    const result = await synthesizeLiveTake({
      text: taggedText,
      speaker,
      languageCode: lang.code,
      ...controls,
    });

    const nextCookie = buildQuotaCookie(quota.count + 1, secret);
    const res = NextResponse.json({
      ...result,
      remainingVisitorTakes: Math.max(0, serverEnv.sessionTakeCap - (quota.count + 1)),
    });
    res.headers.set('Set-Cookie', formatSetCookieHeader(nextCookie));
    return res;
  } catch (err) {
    const status = (err as Error & { status?: number }).status ?? 502;
    const message = err instanceof Error ? redactSecrets(err.message) : 'Synthesis failed.';
    return NextResponse.json({ error: message }, { status: status >= 400 && status < 600 ? status : 502 });
  }
}
