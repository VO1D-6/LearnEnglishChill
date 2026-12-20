import type { LevelProgressRecord } from '../storage/db';
import type { IslandDefinition, PhonicsCurriculum, PhonicsLevel } from '../types/curriculum';

export interface TodayRecommendation {
  phonicsLevel: PhonicsLevel;
  island: IslandDefinition;
  isPinnedFallback: boolean;
}

/**
 * Pick 1 Phonics level (first incomplete, or Stage 1 / Stage 4 review) + 1 Pinned Power Up 1 Island.
 */
export function buildTodayRecommendation(
  phonics: PhonicsCurriculum,
  islands: IslandDefinition[],
  progressList: LevelProgressRecord[],
  pinnedIslandId: string
): TodayRecommendation {
  const progressMap = new Map(progressList.map((p) => [p.levelId, p]));

  const nextPhonics =
    phonics.levels.find((lvl) => {
      const rec = progressMap.get(lvl.levelId);
      return !rec || rec.status !== 'COMPLETED';
    }) ?? phonics.levels[2] ?? phonics.levels[0];

  const pinned = islands.find((i) => i.islandId === pinnedIslandId);
  if (pinned && pinned.isPlayableMvp) {
    return {
      phonicsLevel: nextPhonics,
      island: pinned,
      isPinnedFallback: false
    };
  }

  const fallbackPlayable =
    islands.find((i) => i.islandId === 'unit_3_farm') ??
    islands.find((i) => i.isPlayableMvp) ??
    islands[0];

  return {
    phonicsLevel: nextPhonics,
    island: fallbackPlayable,
    isPinnedFallback: Boolean(pinned && !pinned.isPlayableMvp)
  };
}

/**
 * Check if eye-protection bedtime animation should trigger upon returning to Home.
 */
export function shouldTriggerBedtime(
  activeSeconds: number,
  dailyLimitMinutes: number,
  bedtimeSnoozeUntilMs = 0,
  nowMs = Date.now()
): boolean {
  if (dailyLimitMinutes <= 0) return false;
  if (bedtimeSnoozeUntilMs > nowMs) return false;
  return activeSeconds >= dailyLimitMinutes * 60;
}

export function formatDurationZh(totalSeconds: number): string {
  const mins = Math.floor(totalSeconds / 60);
  const secs = Math.floor(totalSeconds % 60);
  if (mins <= 0) return `${secs} 秒`;
  return `${mins} 分 ${secs} 秒`;
}
