import { useEffect, useMemo, useState } from 'react';
import { getTopTrickyWords } from '../../domain/chillSrs';
import { formatDurationZh } from '../../domain/dailyPlanner';
import { useGameStore } from '../../domain/useGameStore';
import { audioEngine } from '../../platform/audioEngine';
import { platformBridge } from '../../platform/platformBridge';
import type { QualityTierSetting } from '../../storage/db';
import type { DailyPhraseItem } from '../../types/curriculum';

interface MathChallenge {
  a: number;
  b: number;
  answer: number;
}

function createMathChallenge(): MathChallenge {
  const a = 12 + Math.floor(Math.random() * 38);
  const b = 11 + Math.floor(Math.random() * 38);
  return { a, b, answer: a + b };
}

const TIME_LIMIT_OPTIONS = [
  { minutes: 10, label: '10分钟' },
  { minutes: 15, label: '15分钟' },
  { minutes: 20, label: '20分钟' },
  { minutes: 30, label: '30分钟' },
  { minutes: 0, label: '不限时' }
];

const QUALITY_OPTIONS: { tier: QualityTierSetting; label: string }[] = [
  { tier: 'AUTO', label: 'AUTO 自动' },
  { tier: 'HIGH', label: 'HIGH 高画质' },
  { tier: 'MEDIUM', label: 'MEDIUM 均衡' },
  { tier: 'LOW', label: 'LOW 省电流畅' }
];

export function ParentCornerModal(props: { onClose: () => void }) {
  const { onClose } = props;

  const curriculum = useGameStore((s) => s.curriculum);
  const settings = useGameStore((s) => s.settings);
  const levelProgress = useGameStore((s) => s.levelProgress);
  const wordMastery = useGameStore((s) => s.wordMastery);
  const dailySession = useGameStore((s) => s.dailySession);
  const bedtimeActive = useGameStore((s) => s.bedtimeActive);
  const updateSettings = useGameStore((s) => s.updateSettings);
  const triggerBedtimePreview = useGameStore((s) => s.triggerBedtimePreview);
  const snoozeBedtime = useGameStore((s) => s.snoozeBedtime);
  const showToast = useGameStore((s) => s.showToast);

  const [unlocked, setUnlocked] = useState(false);
  const [challenge, setChallenge] = useState<MathChallenge>(() => createMathChallenge());
  const [answerText, setAnswerText] = useState('');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const handleResetMath = () => {
    audioEngine.playSnapClick();
    setChallenge(createMathChallenge());
    setAnswerText('');
    setErrorMsg(null);
  };

  const handleSubmitAnswer = () => {
    const parsed = Number.parseInt(answerText, 10);
    if (parsed === challenge.answer) {
      audioEngine.playSnapClick();
      void platformBridge.hapticSuccess();
      setUnlocked(true);
      setErrorMsg(null);
    } else {
      audioEngine.playGentleBounce();
      void platformBridge.hapticLight();
      setAnswerText('');
      setErrorMsg('算错啦，请再算一算或点击“换一题”');
    }
  };

  useEffect(() => {
    if (unlocked) return;
    const onKeyDown = (ev: KeyboardEvent) => {
      if (ev.key >= '0' && ev.key <= '9') {
        setErrorMsg(null);
        setAnswerText((prev) => (prev.length < 3 ? `${prev}${ev.key}` : prev));
      } else if (ev.key === 'Backspace') {
        setAnswerText((prev) => prev.slice(0, -1));
      } else if (ev.key === 'Enter') {
        const parsed = Number.parseInt(answerText, 10);
        if (parsed === challenge.answer) {
          audioEngine.playSnapClick();
          setUnlocked(true);
          setErrorMsg(null);
        } else {
          audioEngine.playGentleBounce();
          setAnswerText('');
          setErrorMsg('算错啦，请再算一算或点击“换一题”');
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [unlocked, answerText, challenge.answer]);

  const powerUpUnits = useMemo(
    () => (curriculum?.islands ?? []).filter((island) => island.unitNumber >= 1),
    [curriculum]
  );

  const phonicsLevels = curriculum?.phonics.levels ?? [];
  const completedPhonicsCount = useMemo(() => {
    const completedIds = new Set(
      levelProgress.filter((p) => p.status === 'COMPLETED').map((p) => p.levelId)
    );
    return phonicsLevels.filter((lvl) => completedIds.has(lvl.levelId)).length;
  }, [levelProgress, phonicsLevels]);

  const phonicsProgressPct =
    phonicsLevels.length > 0 ? Math.round((completedPhonicsCount / phonicsLevels.length) * 100) : 0;

  const trickyWords = useMemo(() => getTopTrickyWords(wordMastery, 6), [wordMastery]);

  const dailyPhraseCards = useMemo(() => {
    const allPhrases = curriculum?.dailyPhrases ?? [];
    const phraseMap = new Map(allPhrases.map((p) => [p.phraseId, p]));
    const playedIds = dailySession?.dailyPhraseIds ?? [];

    const matchedPlayed: { phrase: DailyPhraseItem; playedToday: boolean }[] = [];
    for (let i = playedIds.length - 1; i >= 0; i -= 1) {
      const found = phraseMap.get(playedIds[i]);
      if (found && !matchedPlayed.some((item) => item.phrase.phraseId === found.phraseId)) {
        matchedPlayed.push({ phrase: found, playedToday: true });
      }
      if (matchedPlayed.length >= 2) break;
    }

    if (matchedPlayed.length < 2) {
      for (const candidate of allPhrases) {
        if (!matchedPlayed.some((item) => item.phrase.phraseId === candidate.phraseId)) {
          matchedPlayed.push({ phrase: candidate, playedToday: false });
        }
        if (matchedPlayed.length >= 2) break;
      }
    }

    return matchedPlayed;
  }, [curriculum, dailySession]);

  const bgmVolume = settings?.bgmVolume ?? 0.2;

  return (
    <div className="modal-backdrop" role="dialog" aria-modal="true" aria-label="家长角">
      <div className="pixel-oak-frame modal-panel">
        <div className="pixel-oak-inner modal-panel-inner">
          <div className="modal-header">
            <h2 className="modal-title">👨‍👩‍👧 家长角 · 学习与护眼中心</h2>
            <button
              type="button"
              className="pixel-btn pixel-btn-oak modal-close-btn"
              onClick={() => {
                audioEngine.playSnapClick();
                onClose();
              }}
            >
              ✕ 关闭
            </button>
          </div>

          <div className="modal-body scrollable-panel">
            {!unlocked ? (
              <div className="pixel-subcard parent-lock-box">
                <div style={{ fontSize: '18px', fontWeight: 900 }}>🔐 家长验证（防止小朋友误触）</div>
                <div style={{ fontSize: '14px', fontWeight: 700, color: 'var(--ink-muted)' }}>
                  请算出下面两位数加法题的结果即可进入：
                </div>
                <div className="parent-math-problem">
                  {challenge.a} + {challenge.b} = ?
                </div>
                <div className="parent-answer-display" aria-live="polite">
                  {answerText || '请输入答案'}
                </div>
                {errorMsg && <p className="parent-lock-error">{errorMsg}</p>}

                <div className="numpad-grid">
                  {['1', '2', '3', '4', '5', '6', '7', '8', '9'].map((digit) => (
                    <button
                      key={digit}
                      type="button"
                      className="pixel-btn numpad-btn"
                      onClick={() => {
                        audioEngine.playSnapClick();
                        setErrorMsg(null);
                        setAnswerText((prev) => (prev.length < 3 ? `${prev}${digit}` : prev));
                      }}
                    >
                      {digit}
                    </button>
                  ))}
                  <button
                    type="button"
                    className="pixel-btn numpad-btn"
                    onClick={() => {
                      audioEngine.playSnapClick();
                      setAnswerText('');
                      setErrorMsg(null);
                    }}
                  >
                    清空
                  </button>
                  <button
                    type="button"
                    className="pixel-btn numpad-btn"
                    onClick={() => {
                      audioEngine.playSnapClick();
                      setErrorMsg(null);
                      setAnswerText((prev) => (prev.length < 3 ? `${prev}0` : prev));
                    }}
                  >
                    0
                  </button>
                  <button
                    type="button"
                    className="pixel-btn numpad-btn"
                    onClick={() => {
                      audioEngine.playSnapClick();
                      setAnswerText((prev) => prev.slice(0, -1));
                    }}
                  >
                    ⌫
                  </button>
                </div>

                <div style={{ width: '100%', display: 'grid', gridTemplateColumns: '1fr 1.5fr', gap: '10px' }}>
                  <button type="button" className="pixel-btn" onClick={handleResetMath}>
                    🔄 换一题
                  </button>
                  <button
                    type="button"
                    className="pixel-btn pixel-btn-green"
                    disabled={!answerText}
                    onClick={handleSubmitAnswer}
                  >
                    🔓 确认解锁
                  </button>
                </div>
              </div>
            ) : (
              <div className="parent-sections">
                {/* 1. 本周课外班单元置顶 */}
                <section className="pixel-subcard parent-section-card">
                  <h3 className="parent-section-title">📌 本周课外班单元置顶</h3>
                  <div style={{ fontSize: '13px', fontWeight: 700, color: 'var(--ink-muted)' }}>
                    共 9 个 Power Up 1 单元。其中 <strong>Unit 1 / Unit 3 / Unit 6</strong>{' '}
                    为完整 MVP 可通关关卡（拼词、切长词、造句桥、3D短故事），其余单元提供单词预览磨耳朵。
                  </div>
                  <div className="parent-chips-wrap">
                    {powerUpUnits.map((island) => {
                      const isPinned = settings?.pinnedIslandId === island.islandId;
                      return (
                        <button
                          key={island.islandId}
                          type="button"
                          className={`pixel-chip parent-chip-btn ${isPinned ? 'parent-chip-btn--active' : ''}`}
                          onClick={() => {
                            audioEngine.playSnapClick();
                            void updateSettings({ pinnedIslandId: island.islandId });
                            showToast(`📌 已置顶本周单元：${island.titleZh}`);
                          }}
                        >
                          <span>
                            U{island.unitNumber} · {island.titleZh}
                          </span>
                          <span
                            className={`pixel-badge ${island.isPlayableMvp ? 'pixel-badge--green' : 'pixel-badge--muted'}`}
                          >
                            {island.isPlayableMvp ? 'MVP完整' : '预览'}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </section>

                {/* 2. 护眼防沉迷时长 */}
                <section className="pixel-subcard parent-section-card">
                  <h3 className="parent-section-title">🌙 护眼防沉迷时长</h3>
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px' }}>
                    <span style={{ fontSize: '15px', fontWeight: 800 }}>
                      今日已陪伴学习：{formatDurationZh(dailySession?.activeSeconds ?? 0)}
                    </span>
                    <span className="pixel-badge">
                      {settings?.dailyLimitMinutes ? `上限 ${settings.dailyLimitMinutes} 分钟` : '不限时'}
                    </span>
                  </div>

                  <div className="parent-chips-wrap">
                    {TIME_LIMIT_OPTIONS.map((opt) => {
                      const active = (settings?.dailyLimitMinutes ?? 15) === opt.minutes;
                      return (
                        <button
                          key={opt.minutes}
                          type="button"
                          className={`pixel-chip parent-chip-btn ${active ? 'parent-chip-btn--active' : ''}`}
                          onClick={() => {
                            audioEngine.playSnapClick();
                            void updateSettings({ dailyLimitMinutes: opt.minutes });
                            showToast(`⏱️ 每日护眼时长已设为：${opt.label}`);
                          }}
                        >
                          {opt.label}
                        </button>
                      );
                    })}
                  </div>

                  {bedtimeActive && (
                    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '8px' }}>
                      <button
                        type="button"
                        className="pixel-btn pixel-btn-green"
                        onClick={() => {
                          audioEngine.playSnapClick();
                          void snoozeBedtime(10);
                          showToast('⏰ 已为孩子续时 10 分钟');
                          onClose();
                        }}
                      >
                        ⏰ 续时 10 分钟
                      </button>
                      <button
                        type="button"
                        className="pixel-btn pixel-btn-gold"
                        onClick={() => {
                          audioEngine.playSnapClick();
                          void updateSettings({ dailyLimitMinutes: 0 });
                          void snoozeBedtime(120);
                          showToast('🔓 已解除今日时长锁定');
                          onClose();
                        }}
                      >
                        🔓 今日不限时
                      </button>
                    </div>
                  )}

                  <button
                    type="button"
                    className="pixel-btn pixel-btn-blue"
                    onClick={() => {
                      audioEngine.playSnapClick();
                      triggerBedtimePreview();
                    }}
                  >
                    🌌 立即预览晚安动画
                  </button>
                </section>

                {/* 3. 学习晴雨表 & 今日亲子顺嘴练 */}
                <section className="pixel-subcard parent-section-card">
                  <h3 className="parent-section-title">🌤️ 学习晴雨表 & 今日亲子顺嘴练</h3>

                  <div>
                    <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '6px', fontSize: '14px', fontWeight: 800 }}>
                      <span>Phonics 拼读通关进度</span>
                      <span>
                        {completedPhonicsCount} / {phonicsLevels.length} 关（{phonicsProgressPct}%）
                      </span>
                    </div>
                    <div className="parent-progress-bar" aria-label="Phonics 完成进度">
                      <div className="parent-progress-fill" style={{ width: `${phonicsProgressPct}%` }} />
                    </div>
                    <div style={{ marginTop: '6px', fontSize: '13px', fontWeight: 700, color: 'var(--ink-muted)' }}>
                      今日完成拼读 {dailySession?.phonicsDone ?? 0} 关 · 主题岛 {dailySession?.islandDone ?? 0} 次
                    </div>
                  </div>

                  <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
                    <div className="parent-setting-label">📌 近期重点复听卡壳词（轻点听英音）：</div>
                    {trickyWords.length === 0 ? (
                      <div className="tricky-word-row" style={{ justifyContent: 'center', color: 'var(--ink-muted)', fontWeight: 700 }}>
                        暂无卡壳词记录，孩子拼读非常稳哦！
                      </div>
                    ) : (
                      trickyWords.map((w) => (
                        <div key={w.wordId} className="tricky-word-row">
                          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                            <strong style={{ fontSize: '16px' }}>{w.wordText}</strong>
                            <span style={{ fontSize: '13px', color: 'var(--ink-muted)', fontWeight: 700 }}>
                              {w.meaningZh}
                            </span>
                            <span className="pixel-badge pixel-badge--muted">复听 {w.hesitationCount} 次</span>
                          </div>
                          <button
                            type="button"
                            className="pixel-chip"
                            onClick={() => {
                              void platformBridge.hapticLight();
                              void audioEngine.playClip(w.audioPath, w.wordText);
                            }}
                          >
                            🔊 听英音
                          </button>
                        </div>
                      ))
                    )}
                  </div>

                  <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                    <div className="parent-setting-label">💬 今日亲子顺嘴练（2 句生活高频英音）：</div>
                    {dailyPhraseCards.map(({ phrase, playedToday }) => (
                      <div key={phrase.phraseId} className="phrase-tip-card">
                        <div className="phrase-tip-head">
                          <span className={`pixel-badge ${playedToday ? 'pixel-badge--green' : 'pixel-badge--muted'}`}>
                            {playedToday ? '✓ 今日互动过' : '✨ 今日推荐顺嘴句'}
                          </span>
                          <button
                            type="button"
                            className="pixel-chip"
                            onClick={() => {
                              void platformBridge.hapticLight();
                              void audioEngine.playClip(phrase.promptAudio, phrase.promptText);
                            }}
                          >
                            🔊 播放示范
                          </button>
                        </div>
                        <div style={{ fontSize: '15px', fontWeight: 900 }}>{phrase.promptText}</div>
                        <div style={{ fontSize: '13px', fontWeight: 700, color: 'var(--ink-muted)' }}>
                          {phrase.promptZh}
                        </div>
                        <div style={{ fontSize: '13px', fontWeight: 800, color: '#2b6b36' }}>
                          💡 亲子贴士：{phrase.parentTipZh}
                        </div>
                      </div>
                    ))}
                  </div>
                </section>

                {/* 4. 声音与平板画质设置 */}
                <section className="pixel-subcard parent-section-card">
                  <h3 className="parent-section-title">🎛️ 声音与平板画质设置</h3>

                  <div className="parent-setting-row">
                    <span className="parent-setting-label">安静模式（公共场所或夜间可免开口点击魔药瓶充能）</span>
                    <button
                      type="button"
                      className={`pixel-btn ${settings?.quietMode ? 'pixel-btn-blue' : ''}`}
                      onClick={() => {
                        audioEngine.playSnapClick();
                        void updateSettings({ quietMode: !(settings?.quietMode ?? false) });
                      }}
                    >
                      {settings?.quietMode ? '🤫 安静模式：已开启' : '🎙️ 语音互动：已开启'}
                    </button>
                  </div>

                  <div className="parent-setting-row">
                    <span className="parent-setting-label">英音朗读语速</span>
                    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '8px' }}>
                      <button
                        type="button"
                        className={`pixel-btn ${(settings?.speechRate ?? 0.9) === 0.9 ? 'pixel-btn-green' : ''}`}
                        onClick={() => {
                          audioEngine.playSnapClick();
                          void updateSettings({ speechRate: 0.9 });
                          showToast('🗣️ 已切换为 0.9x 标准温和语速');
                        }}
                      >
                        0.9x 标准温和
                      </button>
                      <button
                        type="button"
                        className={`pixel-btn ${settings?.speechRate === 0.75 ? 'pixel-btn-green' : ''}`}
                        onClick={() => {
                          audioEngine.playSnapClick();
                          void updateSettings({ speechRate: 0.75 });
                          showToast('🐢 已切换为 0.75x 慢速清晰语速');
                        }}
                      >
                        0.75x 慢速清晰
                      </button>
                    </div>
                  </div>

                  <div className="parent-setting-row">
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                      <span className="parent-setting-label">
                        背景轻音乐（当前：{bgmVolume <= 0.01 ? '已静音' : `${Math.round(bgmVolume * 200)}%`}）
                      </span>
                      <button
                        type="button"
                        className="pixel-chip"
                        onClick={() => {
                          audioEngine.playSnapClick();
                          void updateSettings({ bgmVolume: bgmVolume > 0.01 ? 0 : 0.2 });
                        }}
                      >
                        {bgmVolume > 0.01 ? '🔇 关闭音乐' : '🎵 开启音乐'}
                      </button>
                    </div>
                    <input
                      type="range"
                      min={0}
                      max={0.5}
                      step={0.05}
                      value={bgmVolume}
                      aria-label="背景音乐音量"
                      className="parent-volume-slider"
                      onChange={(e) => {
                        void updateSettings({ bgmVolume: Number.parseFloat(e.target.value) });
                      }}
                    />
                  </div>

                  <div className="parent-setting-row">
                    <span className="parent-setting-label">3D 积木世界画质档位</span>
                    <div className="parent-chips-wrap">
                      {QUALITY_OPTIONS.map((opt) => {
                        const active = (settings?.qualityTier ?? 'AUTO') === opt.tier;
                        return (
                          <button
                            key={opt.tier}
                            type="button"
                            className={`pixel-chip parent-chip-btn ${active ? 'parent-chip-btn--active' : ''}`}
                            onClick={() => {
                              audioEngine.playSnapClick();
                              void updateSettings({ qualityTier: opt.tier });
                              showToast(`🖥️ 3D 画质已调整为：${opt.label}`);
                            }}
                          >
                            {opt.label}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </section>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
