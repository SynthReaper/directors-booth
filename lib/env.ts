/**
 * Centralized server environment access.
 * Never hardcode API keys, model IDs, or preview URLs anywhere in source.
 */
export const serverEnv = {
  get apiKey(): string {
    return (process.env.SARVAM_API_KEY ?? '').trim();
  },
  get ttsModel(): string {
    return (process.env.SARVAM_TTS_MODEL ?? '').trim();
  },
  get ttsBaseUrl(): string {
    return (process.env.SARVAM_TTS_BASE_URL ?? '').trim().replace(/\/+$/, '');
  },
  get liveRetakeEnabled(): boolean {
    return process.env.LIVE_RETAKE_ENABLED === 'true';
  },
  get cookieSigningSecret(): string {
    return (process.env.COOKIE_SIGNING_SECRET ?? '').trim();
  },
  get sessionTakeCap(): number {
    const parsed = Number.parseInt(process.env.SESSION_TAKE_CAP ?? '5', 10);
    return Number.isFinite(parsed) && parsed > 0 ? parsed : 5;
  },
  get dailyTakeCap(): number {
    const parsed = Number.parseInt(process.env.DAILY_TAKE_CAP ?? '100', 10);
    return Number.isFinite(parsed) && parsed > 0 ? parsed : 100;
  },
  get upstashUrl(): string {
    return (process.env.UPSTASH_REDIS_REST_URL ?? '').trim().replace(/\/+$/, '');
  },
  get upstashToken(): string {
    return (process.env.UPSTASH_REDIS_REST_TOKEN ?? '').trim();
  },
};

export function hasLiveTtsConfig(): boolean {
  return Boolean(
    serverEnv.liveRetakeEnabled &&
      serverEnv.apiKey &&
      serverEnv.ttsModel &&
      serverEnv.ttsBaseUrl
  );
}
