import crypto from 'node:crypto';
import { serverEnv } from './env';

export const TAKE_QUOTA_COOKIE = 'db_take_quota';

interface QuotaPayload {
  count: number;
  day: string;
}

function todayUtc(): string {
  return new Date().toISOString().slice(0, 10);
}

function sign(data: string, secret: string): string {
  return crypto.createHmac('sha256', secret).update(data).digest('base64url');
}

function safeEqual(a: string, b: string): boolean {
  const ab = Buffer.from(a);
  const bb = Buffer.from(b);
  if (ab.length !== bb.length) return false;
  return crypto.timingSafeEqual(ab, bb);
}

export function readQuotaCookie(
  rawCookie: string | undefined,
  secret: string
): QuotaPayload {
  const fallback: QuotaPayload = { count: 0, day: todayUtc() };
  if (!rawCookie || !secret) return fallback;

  const dotIdx = rawCookie.lastIndexOf('.');
  if (dotIdx <= 0) return fallback;

  const encoded = rawCookie.slice(0, dotIdx);
  const sig = rawCookie.slice(dotIdx + 1);
  const expectedSig = sign(encoded, secret);

  if (!safeEqual(sig, expectedSig)) return fallback;

  try {
    const parsed = JSON.parse(Buffer.from(encoded, 'base64url').toString('utf8')) as QuotaPayload;
    if (parsed.day !== todayUtc() || !Number.isInteger(parsed.count) || parsed.count < 0) {
      return fallback;
    }
    return parsed;
  } catch {
    return fallback;
  }
}

export function buildQuotaCookie(count: number, secret: string): string {
  const payload: QuotaPayload = { count, day: todayUtc() };
  const encoded = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const sig = sign(encoded, secret);
  return `${encoded}.${sig}`;
}

export function formatSetCookieHeader(value: string): string {
  const secure = process.env.NODE_ENV === 'production' ? '; Secure' : '';
  return `${TAKE_QUOTA_COOKIE}=${value}; Path=/; HttpOnly; SameSite=Lax; Max-Age=86400${secure}`;
}

/**
 * Optional cross-instance daily cap via Upstash Redis REST API.
 * If Upstash is not configured, returns allowed=true (manual kill switch: LIVE_RETAKE_ENABLED=false).
 */
export async function checkGlobalDailyCap(): Promise<{ allowed: boolean; remaining: number | null }> {
  const url = serverEnv.upstashUrl;
  const token = serverEnv.upstashToken;
  if (!url || !token) {
    return { allowed: true, remaining: null };
  }

  const key = `directors-booth:daily:${todayUtc()}`;
  const resp = await fetch(`${url}/pipeline`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify([
      ['INCR', key],
      ['EXPIRE', key, 90000, 'NX'],
    ]),
    cache: 'no-store',
  });

  if (!resp.ok) {
    return { allowed: true, remaining: null };
  }

  const data = (await resp.json()) as Array<{ result?: number }>;
  const count = Number(data?.[0]?.result ?? 0);
  const cap = serverEnv.dailyTakeCap;
  return {
    allowed: count <= cap,
    remaining: Math.max(0, cap - count),
  };
}
