import Dexie, { type Table } from 'dexie';
import type {
  CurriculumBundle,
  DailyPhraseItem,
  IslandDefinition,
  PhonicsCurriculum,
  SightWordItem
} from '../types/curriculum';

export interface LevelProgressRecord {
  levelId: string;
  trackType: 'PHONICS' | 'ISLAND';
  status: 'LOCKED' | 'UNLOCKED' | 'COMPLETED';
  completedCount: number;
  lastPlayedAt: number;
}

export interface WordMasteryRecord {
  wordId: string;
  wordText: string;
  meaningZh: string;
  audioPath: string;
  exposureCount: number;
  hesitationCount: number;
  trickyLevel: number;
  nextReviewAt: number;
  lastSeenAt: number;
}

export interface BuddyProfileRecord {
  id: string;
  name: string;
  stage: number;
  energyXp: number;
  equippedHatId: string | null;
  equippedPropId: string | null;
}

export interface BaseplateBlockRecord {
  instanceId: string;
  propId: string;
  label: string;
  gridX: number;
  gridZ: number;
  rotationY: number;
  placed: boolean;
}

export interface DailySessionRecord {
  dateYmd: string;
  activeSeconds: number;
  phonicsDone: number;
  islandDone: number;
  dailyPhraseIds: string[];
}

export type QualityTierSetting = 'AUTO' | 'HIGH' | 'MEDIUM' | 'LOW';

export interface ParentSettingsRecord {
  id: string;
  pinnedIslandId: string;
  dailyLimitMinutes: number;
  quietMode: boolean;
  speechRate: 0.9 | 0.75;
  bgmVolume: number;
  qualityTier: QualityTierSetting;
  bedtimeSnoozeUntil: number;
}

class BlockyPhonicsDB extends Dexie {
  levelProgress!: Table<LevelProgressRecord, string>;
  wordMastery!: Table<WordMasteryRecord, string>;
  buddyProfile!: Table<BuddyProfileRecord, string>;
  baseplateBlocks!: Table<BaseplateBlockRecord, string>;
  dailySessions!: Table<DailySessionRecord, string>;
  parentSettings!: Table<ParentSettingsRecord, string>;

  constructor() {
    super('blocky_phonics_db');
    this.version(1).stores({
      levelProgress: 'levelId, trackType, status',
      wordMastery: 'wordId, trickyLevel, nextReviewAt',
      buddyProfile: 'id',
      baseplateBlocks: 'instanceId, propId, placed',
      dailySessions: 'dateYmd',
      parentSettings: 'id'
    });
  }
}

export const db = new BlockyPhonicsDB();

export function getTodayYmd(now = new Date()): string {
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export async function ensureSeedData(): Promise<void> {
  const buddy = await db.buddyProfile.get('brix');
  if (!buddy) {
    await db.buddyProfile.put({
      id: 'brix',
      name: 'Brix',
      stage: 1,
      energyXp: 24,
      equippedHatId: null,
      equippedPropId: null
    });
  }

  const settings = await db.parentSettings.get('default');
  if (!settings) {
    await db.parentSettings.put({
      id: 'default',
      pinnedIslandId: 'unit_3_farm',
      dailyLimitMinutes: 15,
      quietMode: false,
      speechRate: 0.9,
      bgmVolume: 0.2,
      qualityTier: 'AUTO',
      bedtimeSnoozeUntil: 0
    });
  }

  const blockCount = await db.baseplateBlocks.count();
  if (blockCount === 0) {
    await db.baseplateBlocks.bulkPut([
      {
        instanceId: 'prop_bed_init',
        propId: 'bed',
        label: 'Red Bed',
        gridX: -2,
        gridZ: 0,
        rotationY: 0,
        placed: true
      },
      {
        instanceId: 'prop_lamp_init',
        propId: 'lamp',
        label: 'Warm Lamp',
        gridX: -1,
        gridZ: -2,
        rotationY: 0,
        placed: true
      },
      {
        instanceId: 'prop_cake_init',
        propId: 'cake',
        label: 'Cake Table',
        gridX: 2,
        gridZ: -1,
        rotationY: 0,
        placed: true
      },
      {
        instanceId: 'prop_duck_init',
        propId: 'duck',
        label: 'Yellow Duck',
        gridX: 2,
        gridZ: 2,
        rotationY: -0.4,
        placed: true
      }
    ]);
  }

  const progressCount = await db.levelProgress.count();
  if (progressCount === 0) {
    const now = Date.now();
    await db.levelProgress.bulkPut([
      { levelId: 'ph_0_1', trackType: 'PHONICS', status: 'UNLOCKED', completedCount: 0, lastPlayedAt: now },
      { levelId: 'ph_0_2', trackType: 'PHONICS', status: 'UNLOCKED', completedCount: 0, lastPlayedAt: now },
      { levelId: 'ph_1_1', trackType: 'PHONICS', status: 'UNLOCKED', completedCount: 0, lastPlayedAt: now },
      { levelId: 'ph_2_1', trackType: 'PHONICS', status: 'UNLOCKED', completedCount: 0, lastPlayedAt: now },
      { levelId: 'ph_4_1', trackType: 'PHONICS', status: 'UNLOCKED', completedCount: 0, lastPlayedAt: now },
      { levelId: 'unit_1_school', trackType: 'ISLAND', status: 'UNLOCKED', completedCount: 0, lastPlayedAt: now },
      { levelId: 'unit_3_farm', trackType: 'ISLAND', status: 'UNLOCKED', completedCount: 0, lastPlayedAt: now },
      { levelId: 'unit_6_zoo', trackType: 'ISLAND', status: 'UNLOCKED', completedCount: 0, lastPlayedAt: now }
    ]);
  }

  const today = getTodayYmd();
  const session = await db.dailySessions.get(today);
  if (!session) {
    await db.dailySessions.put({
      dateYmd: today,
      activeSeconds: 0,
      phonicsDone: 0,
      islandDone: 0,
      dailyPhraseIds: ['dp_hungry_cake']
    });
  }
}

export async function loadCurriculumBundle(): Promise<CurriculumBundle> {
  const [phonicsRes, sightRes, dailyRes, islandsRes] = await Promise.all([
    fetch('./curriculum/phonics_stages.json'),
    fetch('./curriculum/sight_words.json'),
    fetch('./curriculum/daily_phrases.json'),
    fetch('./curriculum/islands.json')
  ]);

  if (!phonicsRes.ok || !sightRes.ok || !dailyRes.ok || !islandsRes.ok) {
    throw new Error('Failed to load offline curriculum assets.');
  }

  const [phonics, sightWords, dailyPhrases, islands] = (await Promise.all([
    phonicsRes.json(),
    sightRes.json(),
    dailyRes.json(),
    islandsRes.json()
  ])) as [PhonicsCurriculum, SightWordItem[], DailyPhraseItem[], IslandDefinition[]];

  return { phonics, sightWords, dailyPhrases, islands };
}
