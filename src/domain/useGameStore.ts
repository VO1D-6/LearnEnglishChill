import { create } from 'zustand';
import {
  db,
  ensureSeedData,
  getTodayYmd,
  loadCurriculumBundle,
  type BaseplateBlockRecord,
  type BuddyProfileRecord,
  type DailySessionRecord,
  type LevelProgressRecord,
  type ParentSettingsRecord,
  type QualityTierSetting,
  type WordMasteryRecord
} from '../storage/db';
import { audioEngine } from '../platform/audioEngine';
import { recordAttempt, type WordMetaInput } from './chillSrs';
import { shouldTriggerBedtime } from './dailyPlanner';
import type { CurriculumBundle, PhonicsLevel } from '../types/curriculum';

export type ScreenRoute =
  | 'HOME'
  | 'LETTER_SOUND'
  | 'PHONICS_CRAFT'
  | 'SYLLABLE_CHOP'
  | 'SENTENCE_BRIDGE'
  | 'STORY_THEATER';

interface GameState {
  ready: boolean;
  audioUnlocked: boolean;
  curriculum: CurriculumBundle | null;
  screen: ScreenRoute;
  activePhonicsLevelId: string | null;
  activeIslandId: string | null;
  activeStoryId: string | null;

  buddy: BuddyProfileRecord | null;
  baseplateBlocks: BaseplateBlockRecord[];
  levelProgress: LevelProgressRecord[];
  wordMastery: WordMasteryRecord[];
  dailySession: DailySessionRecord | null;
  settings: ParentSettingsRecord | null;

  showMapOverlay: boolean;
  showParentModal: boolean;
  homeDrawer: 'NONE' | 'BLOCKS' | 'DRESS';
  bedtimeActive: boolean;
  toastMessage: string | null;

  bootstrap: () => Promise<void>;
  unlockAudioSession: () => void;
  showToast: (msg: string) => void;
  setShowMapOverlay: (open: boolean) => void;
  setShowParentModal: (open: boolean) => void;
  setHomeDrawer: (drawer: 'NONE' | 'BLOCKS' | 'DRESS') => void;

  startPhonicsLevel: (level: PhonicsLevel) => void;
  startIslandMode: (islandId: string, mode: 'CRAFT' | 'CHOP' | 'BRIDGE' | 'STORY') => void;
  goHome: () => void;

  tickActiveSecond: () => Promise<void>;
  toggleQuietMode: () => Promise<void>;
  updateSettings: (partial: Partial<ParentSettingsRecord>) => Promise<void>;
  equipHat: (hatId: string | null) => Promise<void>;
  toggleBaseplateProp: (instanceId: string) => Promise<void>;
  moveBaseplateProp: (instanceId: string, gridX: number, gridZ: number) => Promise<void>;
  unlockPropReward: (propId: string, label: string) => Promise<void>;
  recordWordOutcome: (meta: WordMetaInput, hesitated: boolean) => Promise<void>;
  markLevelComplete: (levelId: string, trackType: 'PHONICS' | 'ISLAND', starsEarned: number) => Promise<void>;
  recordDailyPhrasePlayed: (phraseId: string) => Promise<void>;
  triggerBedtimePreview: () => void;
  snoozeBedtime: (minutes: number) => Promise<void>;
  getEffectiveQualityTier: () => 'HIGH' | 'MEDIUM' | 'LOW';
}

let toastTimer: number | null = null;
let sessionPersistTick = 0;

export const useGameStore = create<GameState>((set, get) => ({
  ready: false,
  audioUnlocked: false,
  curriculum: null,
  screen: 'HOME',
  activePhonicsLevelId: null,
  activeIslandId: null,
  activeStoryId: null,

  buddy: null,
  baseplateBlocks: [],
  levelProgress: [],
  wordMastery: [],
  dailySession: null,
  settings: null,

  showMapOverlay: false,
  showParentModal: false,
  homeDrawer: 'NONE',
  bedtimeActive: false,
  toastMessage: null,

  bootstrap: async () => {
    await ensureSeedData();
    const [curriculum, buddy, baseplateBlocks, levelProgress, wordMastery, settings, dailySession] =
      await Promise.all([
        loadCurriculumBundle(),
        db.buddyProfile.get('brix'),
        db.baseplateBlocks.toArray(),
        db.levelProgress.toArray(),
        db.wordMastery.toArray(),
        db.parentSettings.get('default'),
        db.dailySessions.get(getTodayYmd())
      ]);

    if (settings) {
      audioEngine.setSpeechRate(settings.speechRate);
      audioEngine.setBgmVolume(settings.bgmVolume);
    }

    const bedtimeNow =
      dailySession && settings
        ? shouldTriggerBedtime(dailySession.activeSeconds, settings.dailyLimitMinutes, settings.bedtimeSnoozeUntil)
        : false;

    set({
      ready: true,
      curriculum,
      buddy: buddy ?? null,
      baseplateBlocks,
      levelProgress,
      wordMastery,
      settings: settings ?? null,
      dailySession: dailySession ?? null,
      bedtimeActive: bedtimeNow
    });
  },

  unlockAudioSession: () => {
    audioEngine.unlockAudio();
    set({ audioUnlocked: true });
  },

  showToast: (msg) => {
    if (toastTimer !== null) window.clearTimeout(toastTimer);
    set({ toastMessage: msg });
    toastTimer = window.setTimeout(() => {
      set({ toastMessage: null });
    }, 2600);
  },

  setShowMapOverlay: (open) => set({ showMapOverlay: open, homeDrawer: 'NONE' }),
  setShowParentModal: (open) => set({ showParentModal: open, homeDrawer: 'NONE' }),
  setHomeDrawer: (drawer) => set({ homeDrawer: drawer }),

  startPhonicsLevel: (level) => {
    const route: ScreenRoute =
      level.mode === 'LETTER_SOUND'
        ? 'LETTER_SOUND'
        : level.mode === 'SYLLABLE_CHOP'
          ? 'SYLLABLE_CHOP'
          : 'PHONICS_CRAFT';
    set({
      screen: route,
      activePhonicsLevelId: level.levelId,
      activeIslandId: null,
      activeStoryId: null,
      showMapOverlay: false,
      homeDrawer: 'NONE'
    });
  },

  startIslandMode: (islandId, mode) => {
    const cur = get().curriculum;
    const island = cur?.islands.find((i) => i.islandId === islandId);
    const route: ScreenRoute =
      mode === 'CRAFT'
        ? 'PHONICS_CRAFT'
        : mode === 'CHOP'
          ? 'SYLLABLE_CHOP'
          : mode === 'BRIDGE'
            ? 'SENTENCE_BRIDGE'
            : 'STORY_THEATER';

    set({
      screen: route,
      activeIslandId: islandId,
      activePhonicsLevelId: null,
      activeStoryId: mode === 'STORY' ? island?.stories?.[0]?.storyId ?? null : null,
      showMapOverlay: false,
      homeDrawer: 'NONE'
    });
  },

  goHome: () => {
    const { dailySession, settings } = get();
    const shouldSleep =
      dailySession && settings
        ? shouldTriggerBedtime(dailySession.activeSeconds, settings.dailyLimitMinutes, settings.bedtimeSnoozeUntil)
        : false;
    set({
      screen: 'HOME',
      activePhonicsLevelId: null,
      activeIslandId: null,
      activeStoryId: null,
      showMapOverlay: false,
      homeDrawer: 'NONE',
      bedtimeActive: shouldSleep
    });
  },

  tickActiveSecond: async () => {
    const { ready, bedtimeActive, showParentModal, dailySession, settings, screen } = get();
    if (!ready || bedtimeActive || showParentModal) return;

    const today = getTodayYmd();
    const current = dailySession && dailySession.dateYmd === today
      ? dailySession
      : {
          dateYmd: today,
          activeSeconds: 0,
          phonicsDone: 0,
          islandDone: 0,
          dailyPhraseIds: ['dp_hungry_cake']
        };

    const next: DailySessionRecord = {
      ...current,
      activeSeconds: current.activeSeconds + 1
    };

    const hitBedtimeOnHome =
      screen === 'HOME' &&
      settings &&
      shouldTriggerBedtime(next.activeSeconds, settings.dailyLimitMinutes, settings.bedtimeSnoozeUntil);

    set({
      dailySession: next,
      bedtimeActive: Boolean(hitBedtimeOnHome)
    });

    sessionPersistTick++;
    if (sessionPersistTick % 5 === 0) {
      await db.dailySessions.put(next);
    }
  },

  toggleQuietMode: async () => {
    const settings = get().settings;
    if (!settings) return;
    const next: ParentSettingsRecord = { ...settings, quietMode: !settings.quietMode };
    await db.parentSettings.put(next);
    set({ settings: next });
    get().showToast(next.quietMode ? '已开启安静模式（免开口点击充能）' : '已开启声音互动模式');
  },

  updateSettings: async (partial) => {
    const settings = get().settings;
    if (!settings) return;
    const next: ParentSettingsRecord = { ...settings, ...partial };
    if (partial.speechRate) audioEngine.setSpeechRate(partial.speechRate);
    if (partial.bgmVolume !== undefined) audioEngine.setBgmVolume(partial.bgmVolume);
    await db.parentSettings.put(next);
    set({ settings: next });
  },

  equipHat: async (hatId) => {
    const buddy = get().buddy;
    if (!buddy) return;
    const next = { ...buddy, equippedHatId: hatId };
    await db.buddyProfile.put(next);
    set({ buddy: next });
    audioEngine.playSnapClick();
  },

  toggleBaseplateProp: async (instanceId) => {
    const blocks = get().baseplateBlocks;
    const target = blocks.find((b) => b.instanceId === instanceId);
    if (!target) return;
    const updated = { ...target, placed: !target.placed };
    await db.baseplateBlocks.put(updated);
    set({ baseplateBlocks: blocks.map((b) => (b.instanceId === instanceId ? updated : b)) });
    audioEngine.playSnapClick();
  },

  moveBaseplateProp: async (instanceId, gridX, gridZ) => {
    const blocks = get().baseplateBlocks;
    const target = blocks.find((b) => b.instanceId === instanceId);
    if (!target) return;
    const clampedX = Math.max(-3, Math.min(3, Math.round(gridX)));
    const clampedZ = Math.max(-3, Math.min(3, Math.round(gridZ)));
    const updated = { ...target, gridX: clampedX, gridZ: clampedZ, placed: true };
    await db.baseplateBlocks.put(updated);
    set({ baseplateBlocks: blocks.map((b) => (b.instanceId === instanceId ? updated : b)) });
    audioEngine.playSnapClick();
  },

  unlockPropReward: async (propId, label) => {
    const blocks = get().baseplateBlocks;
    if (blocks.some((b) => b.propId === propId)) return;
    // Find a free grid slot on baseplate
    const occupied = new Set(blocks.filter((b) => b.placed).map((b) => `${b.gridX},${b.gridZ}`));
    let gx = -2;
    let gz = 2;
    outer: for (let z = -2; z <= 2; z++) {
      for (let x = -2; x <= 2; x++) {
        if (Math.abs(x) <= 1 && Math.abs(z) <= 1) continue; // Keep center for Brix
        if (!occupied.has(`${x},${z}`)) {
          gx = x;
          gz = z;
          break outer;
        }
      }
    }
    const newRec: BaseplateBlockRecord = {
      instanceId: `prop_${propId}_${Date.now()}`,
      propId,
      label,
      gridX: gx,
      gridZ: gz,
      rotationY: 0,
      placed: true
    };
    await db.baseplateBlocks.put(newRec);
    set({ baseplateBlocks: [...blocks, newRec] });
  },

  recordWordOutcome: async (meta, hesitated) => {
    const list = get().wordMastery;
    const existing = list.find((w) => w.wordId === meta.wordId);
    const updated = recordAttempt(existing, meta, { hesitated });
    await db.wordMastery.put(updated);
    const nextList = existing
      ? list.map((w) => (w.wordId === meta.wordId ? updated : w))
      : [...list, updated];
    set({ wordMastery: nextList });
  },

  markLevelComplete: async (levelId, trackType, starsEarned) => {
    const { levelProgress, buddy, dailySession } = get();
    const now = Date.now();
    const existing = levelProgress.find((p) => p.levelId === levelId);
    const updated: LevelProgressRecord = {
      levelId,
      trackType,
      status: 'COMPLETED',
      completedCount: (existing?.completedCount ?? 0) + 1,
      lastPlayedAt: now
    };
    await db.levelProgress.put(updated);
    const nextProgress = existing
      ? levelProgress.map((p) => (p.levelId === levelId ? updated : p))
      : [...levelProgress, updated];

    let nextBuddy = buddy;
    if (buddy) {
      const nextXp = buddy.energyXp + starsEarned;
      const nextStage = nextXp >= 80 ? 3 : nextXp >= 45 ? 2 : 1;
      nextBuddy = { ...buddy, energyXp: nextXp, stage: nextStage };
      await db.buddyProfile.put(nextBuddy);
    }

    const today = getTodayYmd();
    const curSession = dailySession ?? {
      dateYmd: today,
      activeSeconds: 0,
      phonicsDone: 0,
      islandDone: 0,
      dailyPhraseIds: []
    };
    const nextSession: DailySessionRecord = {
      ...curSession,
      phonicsDone: curSession.phonicsDone + (trackType === 'PHONICS' ? 1 : 0),
      islandDone: curSession.islandDone + (trackType === 'ISLAND' ? 1 : 0)
    };
    await db.dailySessions.put(nextSession);

    set({
      levelProgress: nextProgress,
      buddy: nextBuddy,
      dailySession: nextSession
    });
  },

  recordDailyPhrasePlayed: async (phraseId) => {
    const { dailySession } = get();
    const today = getTodayYmd();
    const base = dailySession ?? {
      dateYmd: today,
      activeSeconds: 0,
      phonicsDone: 0,
      islandDone: 0,
      dailyPhraseIds: []
    };
    if (base.dailyPhraseIds.includes(phraseId)) return;
    const next: DailySessionRecord = {
      ...base,
      dailyPhraseIds: [...base.dailyPhraseIds, phraseId].slice(-12)
    };
    await db.dailySessions.put(next);
    set({ dailySession: next });
  },

  triggerBedtimePreview: () => {
    set({
      showParentModal: false,
      showMapOverlay: false,
      homeDrawer: 'NONE',
      screen: 'HOME',
      bedtimeActive: true
    });
    void audioEngine.playClip('audio/sentences_uk/ui_sleepy_bye.m4a', "I'm sleepy! See you tomorrow!");
  },

  snoozeBedtime: async (minutes) => {
    const settings = get().settings;
    if (!settings) return;
    const next: ParentSettingsRecord = {
      ...settings,
      bedtimeSnoozeUntil: Date.now() + minutes * 60_000
    };
    await db.parentSettings.put(next);
    set({ settings: next, bedtimeActive: false });
  },

  getEffectiveQualityTier: () => {
    const setting: QualityTierSetting = get().settings?.qualityTier ?? 'AUTO';
    if (setting !== 'AUTO') return setting;
    if (typeof navigator !== 'undefined') {
      const mem = (navigator as Navigator & { deviceMemory?: number }).deviceMemory ?? 4;
      const cores = navigator.hardwareConcurrency ?? 4;
      if (mem <= 2 || cores <= 4) return 'MEDIUM';
    }
    return 'HIGH';
  }
}));
