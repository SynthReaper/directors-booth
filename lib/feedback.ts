import type { FeedbackEntry } from './types';

export interface FeedbackSummary {
  totalFlags: number;
  byReason: Record<string, number>;
  byEmotion: Record<string, number>;
}

/**
 * Aggregates session beta-feedback flags by failure reason and emotion tag
 * for both the Settings & Feedback drawer and the downloadable Sarvam JSON report.
 */
export function summarizeFeedback(entries: readonly FeedbackEntry[]): FeedbackSummary {
  const byReason: Record<string, number> = {};
  const byEmotion: Record<string, number> = {};

  for (const entry of entries) {
    byReason[entry.reason] = (byReason[entry.reason] ?? 0) + 1;
    const emo = entry.emotion || 'none';
    byEmotion[emo] = (byEmotion[emo] ?? 0) + 1;
  }

  return {
    totalFlags: entries.length,
    byReason,
    byEmotion,
  };
}
