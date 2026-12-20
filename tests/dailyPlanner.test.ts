import { describe, expect, it } from 'vitest';
import {
  buildTodayRecommendation,
  formatDurationZh,
  shouldTriggerBedtime
} from '../src/domain/dailyPlanner';
import type { LevelProgressRecord } from '../src/storage/db';
import type { IslandDefinition, PhonicsCurriculum } from '../src/types/curriculum';

const MOCK_PHONICS: PhonicsCurriculum = {
  stages: [
    { stage: 0, title: 'Stage 0', titleZh: '第0阶', descriptionZh: '字母音' },
    { stage: 1, title: 'Stage 1', titleZh: '第1阶', descriptionZh: 'CVC' },
    { stage: 2, title: 'Stage 2', titleZh: '第2阶', descriptionZh: '二合辅音' }
  ],
  levels: [
    { levelId: 'ph_0_1', stage: 0, title: '0-1', subtitle: 'vowels', mode: 'LETTER_SOUND' },
    { levelId: 'ph_0_2', stage: 0, title: '0-2', subtitle: 'twins', mode: 'LETTER_SOUND' },
    { levelId: 'ph_1_1', stage: 1, title: '1-1', subtitle: 'short a', mode: 'PHONICS_CRAFT' },
    { levelId: 'ph_2_1', stage: 2, title: '2-1', subtitle: 'digraphs', mode: 'PHONICS_CRAFT' }
  ]
};

function makeIsland(islandId: string, unitNumber: number, isPlayableMvp: boolean): IslandDefinition {
  return {
    islandId,
    unitNumber,
    title: `Unit ${unitNumber}`,
    titleZh: `主题岛 ${unitNumber}`,
    themeColor: '#7BC96F',
    iconType: 'island',
    isPlayableMvp,
    previewWords: [],
    dailyPhraseIds: [],
    rewardPropId: 'prop',
    rewardPropName: '积木道具'
  };
}

const MOCK_ISLANDS: IslandDefinition[] = [
  makeIsland('unit_0_hello', 0, false),
  makeIsland('unit_1_school', 1, true),
  makeIsland('unit_3_farm', 3, true),
  makeIsland('unit_4_food', 4, false),
  makeIsland('unit_6_zoo', 6, true)
];

function makeProgress(levelId: string, status: LevelProgressRecord['status']): LevelProgressRecord {
  return {
    levelId,
    trackType: 'PHONICS',
    status,
    completedCount: status === 'COMPLETED' ? 1 : 0,
    lastPlayedAt: 1_700_000_000_000
  };
}

describe('dailyPlanner', () => {
  it('selects the first uncompleted phonics level and falls back to stage 1 review when all are completed', () => {
    const firstRec = buildTodayRecommendation(MOCK_PHONICS, MOCK_ISLANDS, [], 'unit_1_school');
    expect(firstRec.phonicsLevel.levelId).toBe('ph_0_1');

    const partialRec = buildTodayRecommendation(
      MOCK_PHONICS,
      MOCK_ISLANDS,
      [makeProgress('ph_0_1', 'COMPLETED'), makeProgress('ph_0_2', 'UNLOCKED')],
      'unit_1_school'
    );
    expect(partialRec.phonicsLevel.levelId).toBe('ph_0_2');

    const allDoneRec = buildTodayRecommendation(
      MOCK_PHONICS,
      MOCK_ISLANDS,
      MOCK_PHONICS.levels.map((lvl) => makeProgress(lvl.levelId, 'COMPLETED')),
      'unit_1_school'
    );
    expect(allDoneRec.phonicsLevel.levelId).toBe('ph_1_1');
  });

  it('respects a pinned playable island and falls back cleanly when a non-MVP island is pinned', () => {
    const pinnedPlayable = buildTodayRecommendation(MOCK_PHONICS, MOCK_ISLANDS, [], 'unit_1_school');
    expect(pinnedPlayable.island.islandId).toBe('unit_1_school');
    expect(pinnedPlayable.isPinnedFallback).toBe(false);

    const pinnedNonMvp = buildTodayRecommendation(MOCK_PHONICS, MOCK_ISLANDS, [], 'unit_4_food');
    expect(pinnedNonMvp.island.islandId).toBe('unit_3_farm');
    expect(pinnedNonMvp.isPinnedFallback).toBe(true);

    const unknownPinned = buildTodayRecommendation(MOCK_PHONICS, MOCK_ISLANDS, [], 'unit_unknown');
    expect(unknownPinned.island.islandId).toBe('unit_3_farm');
    expect(unknownPinned.isPinnedFallback).toBe(false);
  });

  it('evaluates shouldTriggerBedtime for unlimited mode, snooze window, below limit, and at/above limit', () => {
    const nowMs = 1_700_000_000_000;

    expect(shouldTriggerBedtime(3600, 0, 0, nowMs)).toBe(false);
    expect(shouldTriggerBedtime(1200, 15, nowMs + 60_000, nowMs)).toBe(false);
    expect(shouldTriggerBedtime(899, 15, 0, nowMs)).toBe(false);
    expect(shouldTriggerBedtime(900, 15, 0, nowMs)).toBe(true);
    expect(shouldTriggerBedtime(1020, 15, nowMs - 1, nowMs)).toBe(true);
  });

  it('formats durations in Chinese minutes and seconds', () => {
    expect(formatDurationZh(0)).toBe('0 秒');
    expect(formatDurationZh(45)).toBe('45 秒');
    expect(formatDurationZh(60)).toBe('1 分 0 秒');
    expect(formatDurationZh(125)).toBe('2 分 5 秒');
  });
});
