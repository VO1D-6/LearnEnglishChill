import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { HomeScene } from './core/scenes/HomeScene';
import { LetterSoundScene } from './core/scenes/LetterSoundScene';
import { PhonicsCraftingScene } from './core/scenes/PhonicsCraftingScene';
import { SentenceBridgeScene } from './core/scenes/SentenceBridgeScene';
import { StoryTheaterScene } from './core/scenes/StoryTheaterScene';
import { SyllableChopperScene } from './core/scenes/SyllableChopperScene';
import { VoxelEngine } from './core/three/VoxelEngine';
import { getDueTrickyWords } from './domain/chillSrs';
import { buildTodayRecommendation } from './domain/dailyPlanner';
import { useGameStore } from './domain/useGameStore';
import { audioEngine } from './platform/audioEngine';
import { platformBridge } from './platform/platformBridge';
import type {
  DailyPhraseItem,
  PhonicsWordItem,
  SentenceBridgeItem,
  StoryPage,
  SyllableWordItem
} from './types/curriculum';
import { BedtimeOverlay } from './ui/components/BedtimeOverlay';
import { DressUpDrawer, MyBlocksDrawer } from './ui/components/HomeDrawers';
import { MapOverlay } from './ui/components/MapOverlay';
import { ParentCornerModal } from './ui/components/ParentCornerModal';
import { VoiceChargeCard } from './ui/components/VoiceChargeCard';

export default function App() {
  const canvasHostRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<VoxelEngine | null>(null);

  const homeSceneRef = useRef<HomeScene | null>(null);
  const letterSceneRef = useRef<LetterSoundScene | null>(null);
  const craftSceneRef = useRef<PhonicsCraftingScene | null>(null);
  const chopSceneRef = useRef<SyllableChopperScene | null>(null);
  const bridgeSceneRef = useRef<SentenceBridgeScene | null>(null);
  const storySceneRef = useRef<StoryTheaterScene | null>(null);

  const ready = useGameStore((s) => s.ready);
  const audioUnlocked = useGameStore((s) => s.audioUnlocked);
  const curriculum = useGameStore((s) => s.curriculum);
  const screen = useGameStore((s) => s.screen);
  const activePhonicsLevelId = useGameStore((s) => s.activePhonicsLevelId);
  const activeIslandId = useGameStore((s) => s.activeIslandId);
  const activeStoryId = useGameStore((s) => s.activeStoryId);
  const buddy = useGameStore((s) => s.buddy);
  const baseplateBlocks = useGameStore((s) => s.baseplateBlocks);
  const levelProgress = useGameStore((s) => s.levelProgress);
  const wordMastery = useGameStore((s) => s.wordMastery);
  const settings = useGameStore((s) => s.settings);
  const showMapOverlay = useGameStore((s) => s.showMapOverlay);
  const showParentModal = useGameStore((s) => s.showParentModal);
  const homeDrawer = useGameStore((s) => s.homeDrawer);
  const bedtimeActive = useGameStore((s) => s.bedtimeActive);
  const toastMessage = useGameStore((s) => s.toastMessage);

  const bootstrap = useGameStore((s) => s.bootstrap);
  const unlockAudioSession = useGameStore((s) => s.unlockAudioSession);
  const showToast = useGameStore((s) => s.showToast);
  const setShowMapOverlay = useGameStore((s) => s.setShowMapOverlay);
  const setShowParentModal = useGameStore((s) => s.setShowParentModal);
  const setHomeDrawer = useGameStore((s) => s.setHomeDrawer);
  const startPhonicsLevel = useGameStore((s) => s.startPhonicsLevel);
  const startIslandMode = useGameStore((s) => s.startIslandMode);
  const goHome = useGameStore((s) => s.goHome);
  const tickActiveSecond = useGameStore((s) => s.tickActiveSecond);
  const toggleQuietMode = useGameStore((s) => s.toggleQuietMode);
  const unlockPropReward = useGameStore((s) => s.unlockPropReward);
  const recordWordOutcome = useGameStore((s) => s.recordWordOutcome);
  const markLevelComplete = useGameStore((s) => s.markLevelComplete);
  const recordDailyPhrasePlayed = useGameStore((s) => s.recordDailyPhrasePlayed);
  const getEffectiveQualityTier = useGameStore((s) => s.getEffectiveQualityTier);

  // Per-screen interactive local state
  const [itemIndex, setItemIndex] = useState(0);
  const [hesitationCount, setHesitationCount] = useState(0);
  const [craftAllFilled, setCraftAllFilled] = useState(false);
  const [craftBlended, setCraftBlended] = useState(false);
  const [chopDone, setChopDone] = useState(false);
  const [choppedCount, setChoppedCount] = useState(0);
  const [voiceCharged, setVoiceCharged] = useState(false);
  const [bridgeDone, setBridgeDone] = useState(false);
  const [storyMode, setStoryMode] = useState<'LISTEN' | 'READ'>('LISTEN');
  const [storyReaction, setStoryReaction] = useState<string | null>(null);
  const [activePhraseIdx, setActivePhraseIdx] = useState(0);
  const [phraseFeedback, setPhraseFeedback] = useState<string | null>(null);

  const itemStartTimeRef = useRef<number>(Date.now());
  const hesitationRef = useRef<number>(0);

  // Bootstrap Dexie + curriculum + PlatformBridge
  useEffect(() => {
    void bootstrap();
    void platformBridge.init({
      onBackground: () => audioEngine.pauseAll(),
      onForeground: () => audioEngine.resumeAll(),
      onBackButton: () => {
        const st = useGameStore.getState();
        if (st.showParentModal) {
          st.setShowParentModal(false);
          return true;
        }
        if (st.showMapOverlay) {
          st.setShowMapOverlay(false);
          return true;
        }
        if (st.homeDrawer !== 'NONE') {
          st.setHomeDrawer('NONE');
          return true;
        }
        if (st.screen !== 'HOME') {
          st.goHome();
          return true;
        }
        return false;
      }
    });
  }, [bootstrap]);

  // Active eye-protection 1s timer
  useEffect(() => {
    if (!ready) return;
    const id = window.setInterval(() => {
      if (!document.hidden) {
        void tickActiveSecond();
      }
    }, 1000);
    return () => window.clearInterval(id);
  }, [ready, tickActiveSecond]);

  // Initialize Three.js VoxelEngine once container mounts
  useEffect(() => {
    const host = canvasHostRef.current;
    if (!host || engineRef.current) return;
    const engine = new VoxelEngine(host, getEffectiveQualityTier());
    engineRef.current = engine;
    return () => {
      engine.dispose();
      engineRef.current = null;
    };
  }, [getEffectiveQualityTier]);

  // Sync quality tier & thermal low-power idle when overlays are open
  useEffect(() => {
    const engine = engineRef.current;
    if (!engine) return;
    engine.setQualityTier(getEffectiveQualityTier());
    engine.setLowPowerIdle(showMapOverlay || showParentModal);
  }, [settings?.qualityTier, showMapOverlay, showParentModal, getEffectiveQualityTier]);

  // Compute current active level / island data lists
  const activePhonicsLevel = useMemo(
    () => curriculum?.phonics.levels.find((l) => l.levelId === activePhonicsLevelId) ?? null,
    [curriculum, activePhonicsLevelId]
  );

  const activeIsland = useMemo(
    () => curriculum?.islands.find((i) => i.islandId === activeIslandId) ?? null,
    [curriculum, activeIslandId]
  );

  const craftWords: PhonicsWordItem[] = useMemo(() => {
    if (activePhonicsLevel?.craftWords) return activePhonicsLevel.craftWords;
    if (activeIsland?.craftWords) return activeIsland.craftWords;
    return [];
  }, [activePhonicsLevel, activeIsland]);

  const syllableWords: SyllableWordItem[] = useMemo(() => {
    if (activePhonicsLevel?.syllableWords) return activePhonicsLevel.syllableWords;
    if (activeIsland?.syllableWords) return activeIsland.syllableWords;
    return [];
  }, [activePhonicsLevel, activeIsland]);

  const bridgeSentences: SentenceBridgeItem[] = useMemo(
    () => activeIsland?.bridgeSentences ?? [],
    [activeIsland]
  );

  const activeStory = useMemo(() => {
    if (!activeIsland?.stories?.length) return null;
    return (
      activeIsland.stories.find((s) => s.storyId === activeStoryId) ?? activeIsland.stories[0]
    );
  }, [activeIsland, activeStoryId]);

  const recommendation = useMemo(() => {
    if (!curriculum || !settings) return null;
    return buildTodayRecommendation(
      curriculum.phonics,
      curriculum.islands,
      levelProgress,
      settings.pinnedIslandId
    );
  }, [curriculum, settings, levelProgress]);

  const homeDailyPhrases: DailyPhraseItem[] = useMemo(
    () => curriculum?.dailyPhrases ?? [],
    [curriculum]
  );

  const dueTrickyWords = useMemo(
    () => getDueTrickyWords(wordMastery, Date.now(), 3),
    [wordMastery]
  );

  const activeDailyPhrase = homeDailyPhrases[activePhraseIdx % Math.max(1, homeDailyPhrases.length)] ?? null;

  // Reset per-item counters on route/item change
  useEffect(() => {
    setItemIndex(0);
    setHesitationCount(0);
    hesitationRef.current = 0;
    setCraftAllFilled(false);
    setCraftBlended(false);
    setChopDone(false);
    setChoppedCount(0);
    setVoiceCharged(false);
    setBridgeDone(false);
    setStoryReaction(null);
    itemStartTimeRef.current = Date.now();
  }, [screen, activePhonicsLevelId, activeIslandId, activeStoryId]);

  const handleFinishTrack = useCallback(
    async (stars: number) => {
      audioEngine.playVictoryChime();
      void platformBridge.hapticSuccess();
      if (activePhonicsLevel) {
        await markLevelComplete(activePhonicsLevel.levelId, 'PHONICS', stars);
        showToast(`太棒了！完成 ${activePhonicsLevel.title}，获得 ⭐ +${stars}`);
      } else if (activeIsland) {
        await markLevelComplete(activeIsland.islandId, 'ISLAND', stars);
        await unlockPropReward(activeIsland.rewardPropId, activeIsland.rewardPropName);
        showToast(`太棒了！解锁了「${activeIsland.rewardPropName}」摆进大本营啦！⭐ +${stars}`);
      }
      goHome();
    },
    [activePhonicsLevel, activeIsland, markLevelComplete, unlockPropReward, showToast, goHome]
  );

  // Switch active Three.js scene controller when `screen` changes
  useEffect(() => {
    const engine = engineRef.current;
    if (!engine || !ready) return;

    if (screen === 'HOME') {
      const home = new HomeScene({
        onBrixTap: () => {
          audioEngine.playBubblePop();
          void platformBridge.hapticLight();
          const st = useGameStore.getState();
          const phrases = st.curriculum?.dailyPhrases ?? [];
          if (phrases.length > 0) {
            setActivePhraseIdx((prev) => {
              const nextIdx = (prev + 1) % phrases.length;
              const chosen = phrases[nextIdx];
              void audioEngine.playClip(chosen.promptAudio, chosen.promptText);
              void st.recordDailyPhrasePlayed(chosen.phraseId);
              return nextIdx;
            });
            setPhraseFeedback(null);
          }
        },
        onWeatherTap: (type) => {
          audioEngine.playBubblePop();
          const st = useGameStore.getState();
          const targetId = type === 'sun' ? 'dp_weather_sunny' : 'dp_weather_cloudy';
          const foundIdx = (st.curriculum?.dailyPhrases ?? []).findIndex((p) => p.phraseId === targetId);
          if (foundIdx >= 0) {
            setActivePhraseIdx(foundIdx);
            const phrase = st.curriculum!.dailyPhrases[foundIdx];
            void audioEngine.playClip(phrase.promptAudio, phrase.promptText);
            void st.recordDailyPhrasePlayed(phrase.phraseId);
          }
        },
        onPropTap: (propId, label) => {
          audioEngine.playSnapClick();
          void platformBridge.hapticLight();
          const audioGuess = `audio/words_uk/${propId === 'chest' ? 'box' : propId}.m4a`;
          void audioEngine.playClip(audioGuess, label);
          showToast(`🧱 ${label}`);
        }
      });
      homeSceneRef.current = home;
      engine.setSceneController(home);
    } else if (screen === 'LETTER_SOUND') {
      const scene = new LetterSoundScene({
        onPickOption: (letter, isCorrect, audioSound) => {
          void audioEngine.playClip(audioSound, letter);
          const list = activePhonicsLevel?.letterChallenges ?? [];
          const idx = itemIndex;
          const cur = list[idx];
          if (!cur) return;

          if (isCorrect) {
            audioEngine.playVictoryChime();
            void platformBridge.hapticSuccess();
            scene.triggerCelebrate(letter);
            const tookLong = Date.now() - itemStartTimeRef.current > 8500;
            void recordWordOutcome(
              { wordId: cur.id, wordText: cur.letter, meaningZh: cur.wordHint, audioPath: cur.audioWord },
              hesitationRef.current >= 2 || tookLong
            );
            window.setTimeout(() => {
              if (idx + 1 < list.length) {
                setItemIndex(idx + 1);
                setHesitationCount(0);
                hesitationRef.current = 0;
                itemStartTimeRef.current = Date.now();
              } else {
                void handleFinishTrack(6);
              }
            }, 950);
          } else {
            audioEngine.playGentleBounce();
            const nextH = hesitationRef.current + 1;
            hesitationRef.current = nextH;
            setHesitationCount(nextH);
            if (nextH >= 2) scene.triggerHint(cur.letter);
            void audioEngine.playClip('audio/sentences_uk/ui_try_again.m4a', "Hmm, let's listen again!");
          }
        }
      });
      letterSceneRef.current = scene;
      engine.setSceneController(scene);
    } else if (screen === 'PHONICS_CRAFT') {
      const scene = new PhonicsCraftingScene({
        onPhonemePick: (phoneme) => {
          void platformBridge.hapticLight();
          void audioEngine.playClip(phoneme.audio, phoneme.grapheme);
        },
        onSlotFilled: (_slotIdx, phoneme, allFilled) => {
          audioEngine.playSnapClick();
          void platformBridge.hapticLight();
          void audioEngine.playClip(phoneme.audio, phoneme.grapheme);
          if (allFilled) {
            setCraftAllFilled(true);
            audioEngine.playVictoryChime();
          }
        },
        onGentleMiss: () => {
          audioEngine.playGentleBounce();
          const nextH = hesitationRef.current + 1;
          hesitationRef.current = nextH;
          setHesitationCount(nextH);
          if (nextH >= 2) scene.triggerHint();
          void audioEngine.playClip('audio/sentences_uk/ui_try_again.m4a', "Hmm, let's listen again!");
        },
        onBlendComplete: () => {
          setCraftBlended(true);
          void platformBridge.hapticSuccess();
        }
      });
      craftSceneRef.current = scene;
      engine.setSceneController(scene);
    } else if (screen === 'SYLLABLE_CHOP') {
      const scene = new SyllableChopperScene({
        onChopSlash: (count, total) => {
          audioEngine.playChopSlash();
          void platformBridge.hapticLight();
          setChoppedCount(count);
          if (count >= total) {
            setChopDone(true);
          }
        },
        onAllChopped: () => {
          setChopDone(true);
          audioEngine.playVictoryChime();
        },
        onSyllableTap: (_idx, text, audio) => {
          audioEngine.playBubblePop();
          void audioEngine.playClip(audio, text);
        }
      });
      chopSceneRef.current = scene;
      engine.setSceneController(scene);
    } else if (screen === 'SENTENCE_BRIDGE') {
      const scene = new SentenceBridgeScene({
        onChunkPick: (text, audio) => {
          void platformBridge.hapticLight();
          if (audio) void audioEngine.playClip(audio, text);
        },
        onSlotFilled: (chunkText, allFilled) => {
          audioEngine.playSnapClick();
          void platformBridge.hapticLight();
          if (allFilled) {
            setBridgeDone(true);
            scene.startBrixCrossing();
          } else {
            showToast(`✨ "${chunkText}" 搭上木桥啦！`);
          }
        },
        onGentleMiss: () => {
          audioEngine.playGentleBounce();
          const nextH = hesitationRef.current + 1;
          hesitationRef.current = nextH;
          setHesitationCount(nextH);
          if (nextH >= 2) scene.triggerHint();
          void audioEngine.playClip('audio/sentences_uk/ui_try_again.m4a', "Hmm, let's listen again!");
        },
        onBrixCrossed: () => {
          audioEngine.playVictoryChime();
          void platformBridge.hapticSuccess();
        }
      });
      bridgeSceneRef.current = scene;
      engine.setSceneController(scene);
    } else if (screen === 'STORY_THEATER') {
      const scene = new StoryTheaterScene({
        onInteractivePropTap: () => {
          audioEngine.playBubblePop();
          void platformBridge.hapticLight();
        }
      });
      storySceneRef.current = scene;
      engine.setSceneController(scene);
    }
  }, [screen, ready, activePhonicsLevel, handleFinishTrack, itemIndex, recordWordOutcome, showToast]);

  // Sync HomeScene props, hat, and bedtime state
  useEffect(() => {
    if (screen !== 'HOME' || !homeSceneRef.current) return;
    homeSceneRef.current.syncState(buddy?.equippedHatId ?? null, baseplateBlocks, bedtimeActive);
  }, [screen, buddy?.equippedHatId, baseplateBlocks, bedtimeActive]);

  // Load current challenge item into active gameplay scene
  useEffect(() => {
    if (screen === 'LETTER_SOUND' && letterSceneRef.current) {
      const list = activePhonicsLevel?.letterChallenges ?? [];
      const cur = list[itemIndex];
      if (cur) {
        letterSceneRef.current.loadChallenge(cur);
        void audioEngine.playClip(cur.audioSound, cur.letter);
      }
    } else if (screen === 'PHONICS_CRAFT' && craftSceneRef.current) {
      const cur = craftWords[itemIndex];
      if (cur) {
        setCraftAllFilled(false);
        setCraftBlended(false);
        setHesitationCount(0);
        hesitationRef.current = 0;
        itemStartTimeRef.current = Date.now();
        craftSceneRef.current.loadWord(cur);
        for (const p of [...cur.phonemes, ...cur.distractors]) {
          void audioEngine.preloadBuffer(p.audio);
        }
        void audioEngine.playClip(cur.audioWord, cur.text);
      }
    } else if (screen === 'SYLLABLE_CHOP' && chopSceneRef.current) {
      const cur = syllableWords[itemIndex];
      if (cur) {
        setChopDone(false);
        setChoppedCount(0);
        setVoiceCharged(false);
        setHesitationCount(0);
        hesitationRef.current = 0;
        itemStartTimeRef.current = Date.now();
        chopSceneRef.current.loadWord(cur);
        for (const s of cur.syllables) {
          void audioEngine.preloadBuffer(s.audio);
        }
        void audioEngine.playClip(cur.audioWord, cur.text);
      }
    } else if (screen === 'SENTENCE_BRIDGE' && bridgeSceneRef.current) {
      const cur = bridgeSentences[itemIndex];
      if (cur) {
        setBridgeDone(false);
        setHesitationCount(0);
        hesitationRef.current = 0;
        itemStartTimeRef.current = Date.now();
        bridgeSceneRef.current.loadSentence(cur);
        void audioEngine.playClip(cur.audioSentence, cur.fullText);
      }
    } else if (screen === 'STORY_THEATER' && storySceneRef.current && activeStory) {
      const page: StoryPage | undefined = activeStory.pages[itemIndex];
      if (page) {
        setStoryReaction(null);
        storySceneRef.current.loadPage(page);
        if (storyMode === 'LISTEN') {
          void audioEngine.playClip(page.audio, page.text);
        }
      }
    }
  }, [
    screen,
    itemIndex,
    activePhonicsLevel,
    craftWords,
    syllableWords,
    bridgeSentences,
    activeStory,
    storyMode
  ]);

  const currentLetterChallenge = activePhonicsLevel?.letterChallenges?.[itemIndex] ?? null;
  const currentCraftWord = craftWords[itemIndex] ?? null;
  const currentSyllableWord = syllableWords[itemIndex] ?? null;
  const currentBridgeSentence = bridgeSentences[itemIndex] ?? null;
  const currentStoryPage = activeStory?.pages?.[itemIndex] ?? null;

  const handleSlideToBlend = async () => {
    if (!currentCraftWord || !craftSceneRef.current) return;
    craftSceneRef.current.triggerSlideSweep();
    await audioEngine.playSequence(
      [
        ...currentCraftWord.phonemes.map((p) => ({ path: p.audio, fallbackText: p.grapheme })),
        { path: currentCraftWord.audioWord, fallbackText: currentCraftWord.text }
      ],
      130
    );
    const tookLong = Date.now() - itemStartTimeRef.current > 11000;
    await recordWordOutcome(
      {
        wordId: currentCraftWord.wordId,
        wordText: currentCraftWord.text,
        meaningZh: currentCraftWord.meaningZh,
        audioPath: currentCraftWord.audioWord
      },
      hesitationRef.current >= 2 || tookLong
    );
  };

  const handleNextCraftWord = () => {
    if (itemIndex + 1 < craftWords.length) {
      setItemIndex((i) => i + 1);
    } else if (activeIsland && activeIsland.syllableWords && activeIsland.syllableWords.length > 0 && !activePhonicsLevel) {
      showToast('拼词完成！接下来挑战切长词方块！');
      startIslandMode(activeIsland.islandId, 'CHOP');
    } else {
      void handleFinishTrack(8);
    }
  };

  const handleNextSyllableWord = async () => {
    if (currentSyllableWord) {
      await recordWordOutcome(
        {
          wordId: currentSyllableWord.wordId,
          wordText: currentSyllableWord.text,
          meaningZh: currentSyllableWord.meaningZh,
          audioPath: currentSyllableWord.audioWord
        },
        hesitationRef.current >= 2
      );
    }
    if (itemIndex + 1 < syllableWords.length) {
      setItemIndex((i) => i + 1);
    } else if (activeIsland && activeIsland.bridgeSentences && activeIsland.bridgeSentences.length > 0) {
      showToast('长词切切切通关！去搭视觉词木桥过河！');
      startIslandMode(activeIsland.islandId, 'BRIDGE');
    } else {
      void handleFinishTrack(10);
    }
  };

  const handleNextBridgeSentence = async () => {
    if (currentBridgeSentence) {
      await recordWordOutcome(
        {
          wordId: currentBridgeSentence.sentenceId,
          wordText: currentBridgeSentence.fullText,
          meaningZh: currentBridgeSentence.meaningZh,
          audioPath: currentBridgeSentence.audioSentence
        },
        hesitationRef.current >= 2
      );
    }
    if (itemIndex + 1 < bridgeSentences.length) {
      setItemIndex((i) => i + 1);
    } else if (activeIsland && activeIsland.stories && activeIsland.stories.length > 0) {
      showToast('木桥搭好啦！来看一段好玩的 3D 英文小故事！');
      startIslandMode(activeIsland.islandId, 'STORY');
    } else {
      void handleFinishTrack(10);
    }
  };

  const handleStoryInteractiveTap = () => {
    if (!currentStoryPage || !storySceneRef.current) return;
    storySceneRef.current.triggerPropReaction();
    setStoryReaction(currentStoryPage.interactiveReactionText);
    void audioEngine.playClip(currentStoryPage.interactiveAudio, currentStoryPage.interactiveProp);
  };

  return (
    <div
      className="app-shell"
      onPointerDownCapture={() => {
        if (!audioUnlocked) unlockAudioSession();
      }}
    >
      {/* Persistent Three.js Voxel Canvas Layer */}
      <div ref={canvasHostRef} className="voxel-canvas-layer" />

      {/*Toast Banner*/}
      {toastMessage && <div className="hud-toast">{toastMessage}</div>}

      {/* =====================================================================
          SCREEN 1: HOME BASEPLATE HUD
          ===================================================================== */}
      {ready && screen === 'HOME' && !bedtimeActive && (
        <div className="hud-layer">
          <div className="hud-top-bar">
            <div className="hud-pill-group hud-interactive">
              <button
                type="button"
                className="pixel-btn"
                aria-label="家长角"
                onClick={() => setShowParentModal(true)}
              >
                ⚙️ 家长角
              </button>
              <button
                type="button"
                className={`pixel-btn ${settings?.quietMode ? 'pixel-btn-blue' : ''}`}
                onClick={() => void toggleQuietMode()}
              >
                {settings?.quietMode ? '🔇 安静模式' : '👂 声音互动'}
              </button>
              <div className="hud-pill" aria-label="星星能量">
                <span>⭐</span>
                <span>{buddy?.energyXp ?? 24}</span>
              </div>
              {dueTrickyWords.length > 0 && (
                <button
                  type="button"
                  className="pixel-btn pixel-btn-gold"
                  onClick={() => {
                    const due = dueTrickyWords[0];
                    homeSceneRef.current?.playBuddyReaction('happy', 1.4);
                    void audioEngine.playClip(due.audioPath, due.wordText);
                    showToast(`💡 Brix 复习彩蛋：${due.wordText}（${due.meaningZh}）`);
                  }}
                >
                  🎁 心愿词：{dueTrickyWords[0].wordText}
                </button>
              )}
            </div>

            <div className="hud-pill hud-interactive">
              <span>🦖 Brix · Lv.{buddy?.stage ?? 1}</span>
            </div>
          </div>

          <div
            style={{
              flex: 1,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: '16px',
              padding: '8px 0'
            }}
          >
            {/* Left-top floating everyday English speech bubble */}
            <div className="hud-interactive" style={{ alignSelf: 'flex-start', maxWidth: 'min(420px, 44vw)' }}>
              {activeDailyPhrase && (
                <div className="pixel-card" style={{ padding: '12px 14px' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '8px' }}>
                    <button
                      type="button"
                      className="pixel-chip"
                      onClick={() => {
                        void audioEngine.playClip(activeDailyPhrase.promptAudio, activeDailyPhrase.promptText);
                        void recordDailyPhrasePlayed(activeDailyPhrase.phraseId);
                      }}
                    >
                      🔊
                    </button>
                    <div>
                      <div style={{ fontWeight: 900, fontSize: 'clamp(15px, 1.55vw, 22px)' }}>
                        {activeDailyPhrase.promptText}
                      </div>
                      <div style={{ fontSize: 'clamp(12px, 1.2vw, 16px)', color: 'var(--ink-muted)', fontWeight: 700 }}>
                        {activeDailyPhrase.promptZh}
                      </div>
                    </div>
                  </div>
                  <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
                    {activeDailyPhrase.replyOptions.map((rep) => (
                      <button
                        key={rep.text}
                        type="button"
                        className="pixel-chip"
                        onClick={() => {
                          const mode =
                            rep.buddyAction === 'EAT_CAKE'
                              ? 'eat'
                              : rep.buddyAction === 'SLEEP_YAWN'
                                ? 'sleep'
                                : 'happy';
                          homeSceneRef.current?.playBuddyReaction(mode, 2.0);
                          void audioEngine.playClip(rep.audio, rep.text);
                          void recordDailyPhrasePlayed(activeDailyPhrase.phraseId);
                          setPhraseFeedback(`${rep.text}（${rep.meaningZh}）`);
                        }}
                      >
                        💬 {rep.text}
                      </button>
                    ))}
                  </div>
                  {phraseFeedback && (
                    <div style={{ marginTop: '6px', fontSize: '13px', fontWeight: 800, color: 'var(--emerald-deep)' }}>
                      ✨ Brix: &quot;{phraseFeedback}&quot;
                    </div>
                  )}
                </div>
              )}
            </div>

            {/* Right: Today's Adventure Oak-Framed Card */}
            {recommendation && (
              <div className="adventure-card pixel-oak-frame hud-interactive">
                <div className="pixel-oak-inner adventure-card-inner">
                  <div className="adventure-header">
                    <h2 className="adventure-title">Today&apos;s Adventure</h2>
                    <span className="pixel-badge">每日轻探险</span>
                  </div>

                  <div className="adventure-row">
                    <div className="adventure-row-text">
                      <span className="adventure-row-label">主线 A · 自然拼读</span>
                      <span className="adventure-row-name">{recommendation.phonicsLevel.title}</span>
                    </div>
                    <button
                      type="button"
                      className="pixel-btn pixel-btn-blue"
                      onClick={() => startPhonicsLevel(recommendation.phonicsLevel)}
                    >
                      Play
                    </button>
                  </div>

                  <div className="adventure-row">
                    <div className="adventure-row-text">
                      <span className="adventure-row-label">
                        主线 B · {recommendation.isPinnedFallback ? '精选体验岛' : '📌 家长置顶单元'}
                      </span>
                      <span className="adventure-row-name">{recommendation.island.titleZh}</span>
                    </div>
                    <button
                      type="button"
                      className="pixel-btn pixel-btn-green adventure-go-btn"
                      onClick={() => startIslandMode(recommendation.island.islandId, 'CRAFT')}
                    >
                      GO!
                    </button>
                  </div>

                  <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
                    <button
                      type="button"
                      className="pixel-chip"
                      onClick={() => startIslandMode(recommendation.island.islandId, 'CHOP')}
                    >
                      ✂️ 切长词
                    </button>
                    <button
                      type="button"
                      className="pixel-chip"
                      onClick={() => startIslandMode(recommendation.island.islandId, 'BRIDGE')}
                    >
                      🌉 造句桥
                    </button>
                    <button
                      type="button"
                      className="pixel-chip"
                      onClick={() => startIslandMode(recommendation.island.islandId, 'STORY')}
                    >
                      📖 3D故事
                    </button>
                  </div>
                </div>
              </div>
            )}
          </div>

          <div className="hud-bottom-dock">
            <div className="hud-dock-actions hud-interactive">
              <button
                type="button"
                className="pixel-btn pixel-btn-oak"
                onClick={() => setShowMapOverlay(true)}
              >
                🏝️ Islands 群岛
              </button>
              <button
                type="button"
                className="pixel-btn"
                onClick={() => setHomeDrawer(homeDrawer === 'BLOCKS' ? 'NONE' : 'BLOCKS')}
              >
                🧱 My Blocks 积木
              </button>
              <button
                type="button"
                className="pixel-btn"
                onClick={() => setHomeDrawer(homeDrawer === 'DRESS' ? 'NONE' : 'DRESS')}
              >
                👕 Dress Up 装扮
              </button>
            </div>
            <div className="hud-pill" style={{ opacity: 0.92 }}>
              <span>👆 轻划海面可微旋观察 3D 小岛</span>
            </div>
          </div>
        </div>
      )}

      {/* =====================================================================
          SCREEN 2A: LETTER SOUND CHECK (STAGE 0)
          ===================================================================== */}
      {ready && screen === 'LETTER_SOUND' && currentLetterChallenge && (
        <div className="hud-layer">
          <div className="hud-top-bar">
            <div className="hud-pill-group hud-interactive">
              <button type="button" className="pixel-btn" onClick={goHome}>
                ⬅️ 返回
              </button>
              <div className="hud-pill">
                <span>{activePhonicsLevel?.title}</span>
                <span>
                  ({itemIndex + 1}/{activePhonicsLevel?.letterChallenges?.length ?? 1})
                </span>
              </div>
              <button
                type="button"
                className="pixel-btn pixel-btn-blue"
                onClick={() =>
                  void audioEngine.playClip(currentLetterChallenge.audioSound, currentLetterChallenge.letter)
                }
              >
                🔊 再听一遍
              </button>
            </div>
            <div className="hud-pill-group hud-interactive">
              <button
                type="button"
                className="pixel-btn"
                onClick={() => {
                  letterSceneRef.current?.triggerHint(currentLetterChallenge.letter);
                  void audioEngine.playClip('audio/sentences_uk/ui_help_me.m4a', 'Help me, please!');
                }}
              >
                🦖 Help me!
              </button>
            </div>
          </div>

          <div className="hud-bottom-dock">
            <div className="hud-pill hud-interactive">
              <span>听一听这个声音 {currentLetterChallenge.soundLabel}，点一点对应的 3D 字母方块！</span>
              <button
                type="button"
                className="pixel-chip"
                onClick={() =>
                  void audioEngine.playClip(currentLetterChallenge.audioWord, currentLetterChallenge.wordHint)
                }
              >
                💡 提示词：{currentLetterChallenge.wordHint}
              </button>
            </div>
            {hesitationCount >= 2 && (
              <div className="pixel-badge pixel-badge--green">✨ 发光的方块就是它哦！</div>
            )}
          </div>
        </div>
      )}

      {/* =====================================================================
          SCREEN 2B: 3D PHONICS CRAFTING WORKBENCH
          ===================================================================== */}
      {ready && screen === 'PHONICS_CRAFT' && currentCraftWord && (
        <div className="hud-layer">
          <div className="hud-top-bar">
            <div className="hud-pill-group hud-interactive">
              <button type="button" className="pixel-btn" onClick={goHome}>
                ⬅️ 返回
              </button>
              <div className="hud-pill">
                <span>🧱 {activeIsland ? activeIsland.titleZh : activePhonicsLevel?.title}</span>
                <span>
                  ({itemIndex + 1}/{craftWords.length})
                </span>
              </div>
              <button
                type="button"
                className="pixel-btn pixel-btn-blue"
                onClick={() =>
                  void audioEngine.playClip(currentCraftWord.audioWord, currentCraftWord.text)
                }
              >
                🔊 {currentCraftWord.text} ({currentCraftWord.meaningZh})
              </button>
            </div>

            <div className="hud-pill-group hud-interactive">
              <button
                type="button"
                className={`pixel-btn ${settings?.quietMode ? 'pixel-btn-blue' : ''}`}
                onClick={() => void toggleQuietMode()}
              >
                {settings?.quietMode ? '🔇 安静模式' : '👂 声音互动'}
              </button>
              <button
                type="button"
                className="pixel-btn"
                onClick={() => {
                  craftSceneRef.current?.triggerHint();
                  void audioEngine.playClip('audio/sentences_uk/ui_help_me.m4a', 'Help me, please!');
                }}
              >
                🦖 Help me!
              </button>
            </div>
          </div>

          <div className="hud-bottom-dock">
            <div className="phonics-rainbow-bar hud-interactive" style={{ flex: 1, maxWidth: 'min(760px, 78vw)' }}>
              <span className="phonics-stage-pill">{currentCraftWord.ipaUk}</span>
              <div className="rainbow-track">
                {currentCraftWord.phonemes.map((p, idx) => (
                  <div
                    key={p.id}
                    className={`rainbow-segment rainbow-segment--${idx % 5} ${
                      !craftAllFilled ? 'rainbow-segment--empty' : ''
                    }`}
                  />
                ))}
              </div>
              {!craftAllFilled ? (
                <span style={{ fontWeight: 800, fontSize: 'clamp(13px, 1.4vw, 16px)' }}>
                  拖或点 3D 字母块放进石槽里！
                </span>
              ) : !craftBlended ? (
                <button
                  type="button"
                  className="pixel-btn pixel-btn-orange"
                  onClick={() => void handleSlideToBlend()}
                >
                  👉 点我彩虹滑音拼读！
                </button>
              ) : (
                <button
                  type="button"
                  className="pixel-btn pixel-btn-green"
                  onClick={handleNextCraftWord}
                >
                  {itemIndex + 1 < craftWords.length ? '下一个词 ➡️' : '太棒了！继续 🎉'}
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {/* =====================================================================
          SCREEN 3: LONG-WORD SYLLABLE CHOPPER + VOICE CHARGE POTION BOTTLE
          ===================================================================== */}
      {ready && screen === 'SYLLABLE_CHOP' && currentSyllableWord && (
        <div className="hud-layer">
          <div className="hud-top-bar">
            <div className="hud-pill-group hud-interactive">
              <button type="button" className="pixel-btn" onClick={goHome}>
                ⬅️ 返回
              </button>
              <div className="hud-pill">
                <span>✂️ 长词切方块</span>
                <span>
                  ({itemIndex + 1}/{syllableWords.length})
                </span>
              </div>
              <button
                type="button"
                className="pixel-btn pixel-btn-blue"
                onClick={() =>
                  void audioEngine.playClip(currentSyllableWord.audioWord, currentSyllableWord.text)
                }
              >
                🔊 {currentSyllableWord.text}（{currentSyllableWord.meaningZh}）
              </button>
            </div>

            <div className="hud-pill-group hud-interactive">
              <button
                type="button"
                className={`pixel-btn ${settings?.quietMode ? 'pixel-btn-blue' : ''}`}
                onClick={() => void toggleQuietMode()}
              >
                {settings?.quietMode ? '🔇 Quiet Mode' : '👂 声音模式'}
              </button>
            </div>
          </div>

          <div
            style={{
              flex: 1,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'flex-end',
              gap: '12px'
            }}
          >
            {/* Right-side Sound Potion Voice Charge Panel */}
            <div className="hud-interactive">
              <VoiceChargeCard
                wordText={currentSyllableWord.text}
                audioWord={currentSyllableWord.audioWord}
                quietMode={Boolean(settings?.quietMode)}
                onCharged={() => {
                  setVoiceCharged(true);
                  chopSceneRef.current?.triggerCelebrate();
                }}
                onToggleQuiet={() => void toggleQuietMode()}
              />
            </div>
          </div>

          <div className="hud-bottom-dock">
            <div className="hud-pill-group hud-interactive">
              {!chopDone ? (
                <button
                  type="button"
                  className="pixel-btn pixel-btn-gold"
                  onClick={() => chopSceneRef.current?.triggerChopNext()}
                >
                  ✂️ 咔嚓切开长词！（已切 {choppedCount}/{Math.max(1, currentSyllableWord.syllables.length - 1)} 刀）
                </button>
              ) : (
                <>
                  {currentSyllableWord.syllables.map((syl, idx) => (
                    <button
                      key={`${syl.text}_${idx}`}
                      type="button"
                      className={`pixel-btn role-${syl.colorRole}`}
                      onClick={() => {
                        chopSceneRef.current?.pulseSyllable(idx);
                        void audioEngine.playClip(syl.audio, syl.text);
                      }}
                    >
                      🔊 {syl.text}
                    </button>
                  ))}
                  <button
                    type="button"
                    className={`pixel-btn ${voiceCharged ? 'pixel-btn-green' : 'pixel-btn-oak'}`}
                    onClick={() => void handleNextSyllableWord()}
                  >
                    {itemIndex + 1 < syllableWords.length ? '下一个长词 ➡️' : '过关收礼物 🎉'}
                  </button>
                </>
              )}
            </div>
          </div>
        </div>
      )}

      {/* =====================================================================
          SCREEN 4: SIGHT WORD SENTENCE BRIDGE
          ===================================================================== */}
      {ready && screen === 'SENTENCE_BRIDGE' && currentBridgeSentence && (
        <div className="hud-layer">
          <div className="hud-top-bar">
            <div className="hud-pill-group hud-interactive">
              <button type="button" className="pixel-btn" onClick={goHome}>
                ⬅️ 返回
              </button>
              <div className="hud-pill">
                <span>🌉 {activeIsland?.title ?? 'Sentence Bridge'}</span>
                <span>
                  ({itemIndex + 1}/{bridgeSentences.length})
                </span>
              </div>
              <button
                type="button"
                className="pixel-btn pixel-btn-blue"
                onClick={() =>
                  void audioEngine.playClip(
                    currentBridgeSentence.audioSentence,
                    currentBridgeSentence.fullText
                  )
                }
              >
                🔊 听整句
              </button>
            </div>

            <div className="hud-pill-group hud-interactive">
              <button
                type="button"
                className="pixel-btn"
                onClick={() => {
                  bridgeSceneRef.current?.triggerHint();
                  void audioEngine.playClip('audio/sentences_uk/ui_help_me.m4a', 'Help me, please!');
                }}
              >
                🦖 Help me!
              </button>
            </div>
          </div>

          <div className="hud-bottom-dock">
            <div className="hud-pill hud-interactive">
              <span>💡 句意：{currentBridgeSentence.meaningZh}</span>
              <span style={{ color: 'var(--ink-muted)' }}>
                （拖或点下方金色视觉词方块补全木桥）
              </span>
            </div>
            {bridgeDone && (
              <button
                type="button"
                className="pixel-btn pixel-btn-green hud-interactive"
                onClick={() => void handleNextBridgeSentence()}
              >
                {itemIndex + 1 < bridgeSentences.length ? '下一座桥 ➡️' : '开宝箱看小故事！📖'}
              </button>
            )}
          </div>
        </div>
      )}

      {/* =====================================================================
          SCREEN 5: 3D VOXEL STORYBOOK THEATER
          ===================================================================== */}
      {ready && screen === 'STORY_THEATER' && activeStory && currentStoryPage && (
        <div className="hud-layer">
          <div className="hud-top-bar">
            <div className="hud-pill-group hud-interactive">
              <button type="button" className="pixel-btn" onClick={goHome}>
                ⬅️ 返回
              </button>
              <div className="hud-pill">
                <span>📖 {activeStory.title}</span>
                <span>
                  ({itemIndex + 1}/{activeStory.pages.length})
                </span>
              </div>
              <button
                type="button"
                className={`pixel-btn ${storyMode === 'LISTEN' ? 'pixel-btn-blue' : 'pixel-btn-orange'}`}
                onClick={() => setStoryMode((m) => (m === 'LISTEN' ? 'READ' : 'LISTEN'))}
              >
                {storyMode === 'LISTEN' ? '🎧 听故事模式' : '🗣️ 我来读模式'}
              </button>
            </div>

            <div className="hud-pill-group hud-interactive">
              <button
                type="button"
                className="pixel-btn pixel-btn-gold"
                onClick={handleStoryInteractiveTap}
              >
                ✨ 点点看 3D 角色彩蛋！
              </button>
            </div>
          </div>

          <div
            style={{
              flex: 1,
              display: 'flex',
              alignItems: 'flex-start',
              justifyContent: 'flex-end',
              paddingTop: '10px'
            }}
          >
            {storyReaction && (
              <div className="pixel-card hud-interactive" style={{ padding: '10px 16px', fontWeight: 900 }}>
                💬 {storyReaction}
              </div>
            )}
          </div>

          <div className="hud-bottom-dock">
            <div className="pixel-oak-frame hud-interactive" style={{ width: '100%' }}>
              <div
                className="pixel-oak-inner"
                style={{
                  padding: '12px 16px',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: '10px'
                }}
              >
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px', alignItems: 'center' }}>
                  {currentStoryPage.tokens.map((tok, idx) => (
                    <button
                      key={`${tok.text}_${idx}`}
                      type="button"
                      className={`pixel-chip ${tok.highlightRole ? `role-${tok.highlightRole}` : ''}`}
                      style={{ fontSize: 'clamp(17px, 2vw, 24px)', padding: '6px 12px' }}
                      onClick={() => {
                        if (tok.audio) {
                          void audioEngine.playClip(tok.audio, tok.text);
                        } else {
                          void audioEngine.playClip(currentStoryPage.audio, currentStoryPage.text);
                        }
                        if (tok.splitHint) showToast(`✂️ 拆分记忆：${tok.splitHint}`);
                      }}
                    >
                      {tok.text}
                    </button>
                  ))}
                </div>

                <div
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: '10px',
                    flexWrap: 'wrap'
                  }}
                >
                  <span style={{ fontWeight: 800, color: 'var(--ink-muted)', fontSize: 'clamp(13px, 1.4vw, 17px)' }}>
                    {currentStoryPage.meaningZh}（点任意单词方块听读音）
                  </span>

                  <div style={{ display: 'flex', gap: '8px' }}>
                    <button
                      type="button"
                      className="pixel-btn pixel-btn-blue"
                      onClick={() =>
                        void audioEngine.playClip(currentStoryPage.audio, currentStoryPage.text)
                      }
                    >
                      🔊 读本页
                    </button>
                    {itemIndex > 0 && (
                      <button
                        type="button"
                        className="pixel-btn"
                        onClick={() => setItemIndex((i) => Math.max(0, i - 1))}
                      >
                        ⬅️ 上一页
                      </button>
                    )}
                    {itemIndex + 1 < activeStory.pages.length ? (
                      <button
                        type="button"
                        className="pixel-btn pixel-btn-green"
                        onClick={() => setItemIndex((i) => i + 1)}
                      >
                        下一页 ➡️
                      </button>
                    ) : (
                      <button
                        type="button"
                        className="pixel-btn pixel-btn-green"
                        onClick={() => void handleFinishTrack(12)}
                      >
                        读完啦！收礼物 🎉
                      </button>
                    )}
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* =====================================================================
          OVERLAYS & DRAWERS
          ===================================================================== */}
      {showMapOverlay && <MapOverlay onClose={() => setShowMapOverlay(false)} />}
      {homeDrawer === 'BLOCKS' && <MyBlocksDrawer onClose={() => setHomeDrawer('NONE')} />}
      {homeDrawer === 'DRESS' && <DressUpDrawer onClose={() => setHomeDrawer('NONE')} />}
      {showParentModal && <ParentCornerModal onClose={() => setShowParentModal(false)} />}
      {bedtimeActive && !showParentModal && (
        <BedtimeOverlay onOpenParent={() => setShowParentModal(true)} />
      )}

      {/* Portrait Mode Friendly Prompt */}
      <div className="portrait-warning-overlay">
        <div className="pixel-card portrait-warning-card">
          <div className="portrait-warning-icon">📱🔄</div>
          <h2 style={{ margin: '0 0 8px', fontWeight: 900 }}>请把平板横过来玩哦！</h2>
          <p style={{ margin: 0, fontWeight: 700, color: 'var(--ink-muted)' }}>
            横屏下 3D 积木工作台和方块伙伴 Brix 最清晰、最好拖！
          </p>
        </div>
      </div>
    </div>
  );
}
