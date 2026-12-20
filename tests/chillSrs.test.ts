import { describe, expect, it } from 'vitest';
import {
  computeNextReviewAt,
  getDueTrickyWords,
  getTopTrickyWords,
  recordAttempt
} from '../src/domain/chillSrs';
import type { WordMasteryRecord } from '../src/storage/db';

const ONE_DAY_MS = 86_400_000;

function makeRecord(
  overrides: Partial<WordMasteryRecord> & { wordId: string }
): WordMasteryRecord {
  return {
    wordText: overrides.wordId,
    meaningZh: '测试词',
    audioPath: `audio/words_uk/${overrides.wordId}.m4a`,
    exposureCount: 1,
    hesitationCount: 0,
    trickyLevel: 0,
    nextReviewAt: 0,
    lastSeenAt: 0,
    ...overrides
  };
}

describe('chillSrs', () => {
  it('computes 1d / 3d / 7d review intervals for trickyLevel 1 / 2 / 3 (and 7d for level 0)', () => {
    const nowMs = 1_700_000_000_000;

    expect(computeNextReviewAt(nowMs, 1)).toBe(nowMs + ONE_DAY_MS);
    expect(computeNextReviewAt(nowMs, 2)).toBe(nowMs + 3 * ONE_DAY_MS);
    expect(computeNextReviewAt(nowMs, 3)).toBe(nowMs + 7 * ONE_DAY_MS);
    expect(computeNextReviewAt(nowMs, 0)).toBe(nowMs + 7 * ONE_DAY_MS);
  });

  it('bumps trickyLevel (capped at 3) and increments hesitationCount on hesitation, and decrements down to 0 on fluent attempts', () => {
    const meta = {
      wordId: 'w_sheep',
      wordText: 'sheep',
      meaningZh: '绵羊',
      audioPath: 'audio/words_uk/sheep.m4a'
    };
    const t0 = 1_700_000_000_000;

    const r1 = recordAttempt(undefined, meta, { hesitated: true, nowMs: t0 });
    expect(r1.trickyLevel).toBe(1);
    expect(r1.hesitationCount).toBe(1);
    expect(r1.exposureCount).toBe(1);
    expect(r1.nextReviewAt).toBe(t0 + ONE_DAY_MS);
    expect(r1.lastSeenAt).toBe(t0);

    const r2 = recordAttempt(r1, meta, { hesitated: true, nowMs: t0 + 1_000 });
    expect(r2.trickyLevel).toBe(2);
    expect(r2.hesitationCount).toBe(2);
    expect(r2.exposureCount).toBe(2);
    expect(r2.nextReviewAt).toBe(t0 + 1_000 + 3 * ONE_DAY_MS);

    const r3 = recordAttempt(r2, meta, { hesitated: true, nowMs: t0 + 2_000 });
    expect(r3.trickyLevel).toBe(3);
    expect(r3.hesitationCount).toBe(3);
    expect(r3.nextReviewAt).toBe(t0 + 2_000 + 7 * ONE_DAY_MS);

    const r4 = recordAttempt(r3, meta, { hesitated: true, nowMs: t0 + 3_000 });
    expect(r4.trickyLevel).toBe(3);
    expect(r4.hesitationCount).toBe(4);
    expect(r4.exposureCount).toBe(4);

    const f1 = recordAttempt(r4, meta, { hesitated: false, nowMs: t0 + 4_000 });
    expect(f1.trickyLevel).toBe(2);
    expect(f1.hesitationCount).toBe(4);
    expect(f1.exposureCount).toBe(5);

    const f2 = recordAttempt(f1, meta, { hesitated: false, nowMs: t0 + 5_000 });
    expect(f2.trickyLevel).toBe(1);

    const f3 = recordAttempt(f2, meta, { hesitated: false, nowMs: t0 + 6_000 });
    expect(f3.trickyLevel).toBe(0);

    const f4 = recordAttempt(f3, meta, { hesitated: false, nowMs: t0 + 7_000 });
    expect(f4.trickyLevel).toBe(0);
    expect(f4.hesitationCount).toBe(4);
  });

  it('filters due tricky words by nextReviewAt <= nowMs and sorts highest trickyLevel first', () => {
    const nowMs = 1_700_000_000_000;
    const records: WordMasteryRecord[] = [
      makeRecord({ wordId: 'mastered', trickyLevel: 0, nextReviewAt: nowMs - 10_000 }),
      makeRecord({ wordId: 'future', trickyLevel: 3, nextReviewAt: nowMs + 1_000 }),
      makeRecord({ wordId: 'lvl1_due', trickyLevel: 1, nextReviewAt: nowMs - 5_000 }),
      makeRecord({ wordId: 'lvl3_due_later', trickyLevel: 3, nextReviewAt: nowMs }),
      makeRecord({ wordId: 'lvl2_due', trickyLevel: 2, nextReviewAt: nowMs - 1_000 }),
      makeRecord({ wordId: 'lvl3_due_earlier', trickyLevel: 3, nextReviewAt: nowMs - 2_000 })
    ];

    const due = getDueTrickyWords(records, nowMs, 3);
    expect(due.map((r) => r.wordId)).toEqual([
      'lvl3_due_earlier',
      'lvl3_due_later',
      'lvl2_due'
    ]);

    const allDue = getDueTrickyWords(records, nowMs, 10);
    expect(allDue.map((r) => r.wordId)).toEqual([
      'lvl3_due_earlier',
      'lvl3_due_later',
      'lvl2_due',
      'lvl1_due'
    ]);
  });

  it('sorts top tricky words by hesitationCount descending and excludes zero-hesitation records', () => {
    const records: WordMasteryRecord[] = [
      makeRecord({ wordId: 'smooth', hesitationCount: 0, trickyLevel: 0 }),
      makeRecord({ wordId: 'two_low', hesitationCount: 2, trickyLevel: 1 }),
      makeRecord({ wordId: 'five', hesitationCount: 5, trickyLevel: 2 }),
      makeRecord({ wordId: 'two_high', hesitationCount: 2, trickyLevel: 3 }),
      makeRecord({ wordId: 'three', hesitationCount: 3, trickyLevel: 1 })
    ];

    const top = getTopTrickyWords(records, 3);
    expect(top.map((r) => r.wordId)).toEqual(['five', 'three', 'two_high']);
  });
});
