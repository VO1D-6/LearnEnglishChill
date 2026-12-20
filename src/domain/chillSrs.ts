import type { WordMasteryRecord } from '../storage/db';

const ONE_DAY_MS = 86_400_000;
const THREE_DAYS_MS = 3 * ONE_DAY_MS;
const SEVEN_DAYS_MS = 7 * ONE_DAY_MS;

export interface WordMetaInput {
  wordId: string;
  wordText: string;
  meaningZh: string;
  audioPath: string;
}

export interface AttemptOutcome {
  hesitated: boolean;
  nowMs?: number;
}

/**
 * Compute next gentle review timestamp using Chill SRS (1d / 3d / 7d intervals).
 */
export function computeNextReviewAt(nowMs: number, trickyLevel: number): number {
  if (trickyLevel <= 0) return nowMs + SEVEN_DAYS_MS;
  if (trickyLevel === 1) return nowMs + ONE_DAY_MS;
  if (trickyLevel === 2) return nowMs + THREE_DAYS_MS;
  return nowMs + SEVEN_DAYS_MS;
}

/**
 * Record an interactive attempt without punishment. Hesitation queues gentle re-exposure.
 */
export function recordAttempt(
  existing: WordMasteryRecord | undefined,
  meta: WordMetaInput,
  outcome: AttemptOutcome
): WordMasteryRecord {
  const nowMs = outcome.nowMs ?? Date.now();
  const prevExposure = existing?.exposureCount ?? 0;
  const prevHesitation = existing?.hesitationCount ?? 0;
  const prevTricky = existing?.trickyLevel ?? 0;

  let nextTricky = prevTricky;
  if (outcome.hesitated) {
    nextTricky = Math.min(3, prevTricky + 1);
  } else if (prevTricky > 0) {
    nextTricky = Math.max(0, prevTricky - 1);
  }

  return {
    wordId: meta.wordId,
    wordText: meta.wordText,
    meaningZh: meta.meaningZh,
    audioPath: meta.audioPath,
    exposureCount: prevExposure + 1,
    hesitationCount: prevHesitation + (outcome.hesitated ? 1 : 0),
    trickyLevel: nextTricky,
    nextReviewAt: computeNextReviewAt(nowMs, nextTricky),
    lastSeenAt: nowMs
  };
}

/**
 * Return words gently due for review (used as Home hunger/gift bubbles).
 */
export function getDueTrickyWords(
  records: WordMasteryRecord[],
  nowMs = Date.now(),
  limit = 5
): WordMasteryRecord[] {
  return records
    .filter((r) => r.trickyLevel > 0 && r.nextReviewAt <= nowMs)
    .sort((a, b) => b.trickyLevel - a.trickyLevel || a.nextReviewAt - b.nextReviewAt)
    .slice(0, limit);
}

/**
 * Return top tricky words for Parent Corner leaderboard.
 */
export function getTopTrickyWords(records: WordMasteryRecord[], limit = 6): WordMasteryRecord[] {
  return records
    .filter((r) => r.hesitationCount > 0)
    .sort((a, b) => b.hesitationCount - a.hesitationCount || b.trickyLevel - a.trickyLevel)
    .slice(0, limit);
}
