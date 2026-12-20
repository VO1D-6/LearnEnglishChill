import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import type {
  DailyPhraseItem,
  IslandDefinition,
  PhonicsCurriculum,
  SightWordItem
} from '../src/types/curriculum';

const CURRENT_DIR = path.dirname(fileURLToPath(import.meta.url));
const PROJECT_ROOT = path.resolve(CURRENT_DIR, '..');
const PUBLIC_DIR = path.join(PROJECT_ROOT, 'public');
const CURRICULUM_DIR = path.join(PUBLIC_DIR, 'curriculum');

function readCurriculumJson<T>(filename: string): T {
  const filePath = path.join(CURRICULUM_DIR, filename);
  return JSON.parse(fs.readFileSync(filePath, 'utf8')) as T;
}

const AUDIO_PATH_REGEX = /^audio\/.*\.m4a$/;

function collectAudioPaths(node: unknown, out: Set<string>): void {
  if (typeof node === 'string') {
    if (AUDIO_PATH_REGEX.test(node)) {
      out.add(node);
    }
    return;
  }
  if (Array.isArray(node)) {
    for (const item of node) {
      collectAudioPaths(item, out);
    }
    return;
  }
  if (node !== null && typeof node === 'object') {
    for (const value of Object.values(node)) {
      collectAudioPaths(value, out);
    }
  }
}

describe('curriculumIntegrity', () => {
  const phonics = readCurriculumJson<PhonicsCurriculum>('phonics_stages.json');
  const sightWords = readCurriculumJson<SightWordItem[]>('sight_words.json');
  const dailyPhrases = readCurriculumJson<DailyPhraseItem[]>('daily_phrases.json');
  const islands = readCurriculumJson<IslandDefinition[]>('islands.json');

  it('has valid non-empty phonics stages and levels matching their mode', () => {
    expect(Array.isArray(phonics.stages)).toBe(true);
    expect(phonics.stages.length).toBeGreaterThan(0);
    expect(Array.isArray(phonics.levels)).toBe(true);
    expect(phonics.levels.length).toBeGreaterThan(0);

    for (const level of phonics.levels) {
      expect(level.levelId.length).toBeGreaterThan(0);
      expect(level.title.length).toBeGreaterThan(0);

      if (level.mode === 'LETTER_SOUND') {
        expect(level.letterChallenges?.length ?? 0).toBeGreaterThan(0);
      } else if (level.mode === 'PHONICS_CRAFT') {
        expect(level.craftWords?.length ?? 0).toBeGreaterThan(0);
      } else if (level.mode === 'SYLLABLE_CHOP') {
        expect(level.syllableWords?.length ?? 0).toBeGreaterThan(0);
      }
    }
  });

  it('has complete sight word groups and daily phrases', () => {
    expect(Array.isArray(sightWords)).toBe(true);
    // Syllabus table contains 58 words across G1-G5 (12+11+11+12+12) under the "60" heading.
    expect(sightWords.length).toBeGreaterThanOrEqual(58);
    expect(sightWords.length).toBeLessThanOrEqual(60);

    const uniqueIds = new Set(sightWords.map((w) => w.wordId));
    expect(uniqueIds.size).toBe(sightWords.length);

    const groups = new Set(sightWords.map((w) => w.group));
    for (const g of ['G1', 'G2', 'G3', 'G4', 'G5']) {
      expect(groups.has(g)).toBe(true);
    }

    expect(Array.isArray(dailyPhrases)).toBe(true);
    expect(dailyPhrases.length).toBeGreaterThan(0);
    for (const phrase of dailyPhrases) {
      expect(phrase.phraseId.length).toBeGreaterThan(0);
      expect(phrase.promptText.length).toBeGreaterThan(0);
      expect(phrase.replyOptions.length).toBeGreaterThan(0);
    }
  });

  it('defines 10 islands covering Starter Hello + Units 1~9 with playable MVP content on Units 1, 3, and 6', () => {
    expect(islands).toHaveLength(10);
    expect(islands.map((i) => i.unitNumber)).toEqual([0, 1, 2, 3, 4, 5, 6, 7, 8, 9]);
    expect(islands[0]?.islandId).toBe('unit_0_hello');

    const playableUnits = islands.filter((i) => i.isPlayableMvp);
    expect(playableUnits.map((i) => i.unitNumber)).toEqual([1, 3, 6]);

    for (const islandId of ['unit_1_school', 'unit_3_farm', 'unit_6_zoo']) {
      const island = islands.find((i) => i.islandId === islandId);
      expect(island).toBeDefined();
      expect(island?.isPlayableMvp).toBe(true);
      expect(island?.craftWords?.length ?? 0).toBeGreaterThan(0);
      expect(island?.syllableWords?.length ?? 0).toBeGreaterThan(0);
      expect(island?.bridgeSentences?.length ?? 0).toBeGreaterThan(0);
      expect(island?.stories?.length ?? 0).toBeGreaterThan(0);
      for (const story of island?.stories ?? []) {
        expect(story.pages.length).toBeGreaterThan(0);
      }
    }
  });

  it('verifies every referenced audio/*.m4a asset across all 4 curriculum JSON files exists and is > 1000 bytes', () => {
    const audioPaths = new Set<string>();
    for (const doc of [phonics, sightWords, dailyPhrases, islands]) {
      collectAudioPaths(doc, audioPaths);
    }

    expect(audioPaths.size).toBeGreaterThan(0);

    const invalidAssets: string[] = [];
    for (const relPath of audioPaths) {
      const fullPath = path.join(PUBLIC_DIR, relPath);
      if (!fs.existsSync(fullPath)) {
        invalidAssets.push(`missing: ${relPath}`);
        continue;
      }
      const stat = fs.statSync(fullPath);
      if (stat.size <= 1000) {
        invalidAssets.push(`undersized (${stat.size} bytes): ${relPath}`);
      }
    }

    expect(invalidAssets).toEqual([]);
  });
});
