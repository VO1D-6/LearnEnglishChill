import { useState } from 'react';
import { useGameStore } from '../../domain/useGameStore';
import { audioEngine } from '../../platform/audioEngine';
import { platformBridge } from '../../platform/platformBridge';
import type { PhonicsLevel } from '../../types/curriculum';

const ISLAND_ICON_MAP: Record<string, string> = {
  harbour: '⛵',
  school: '🏫',
  family: '👨‍👩‍👧',
  farm: '🐑',
  food: '🍰',
  birthday: '🎁',
  zoo: '🐘',
  sport: '🏀',
  home: '🏠',
  beach: '🏖️'
};

function getPhonicsModeLabel(mode: PhonicsLevel['mode']): string {
  if (mode === 'LETTER_SOUND') return '听音辨位';
  if (mode === 'SYLLABLE_CHOP') return '长词切块';
  return '积木拼词';
}

export function MapOverlay(props: { onClose: () => void }) {
  const { onClose } = props;
  const curriculum = useGameStore((s) => s.curriculum);
  const levelProgress = useGameStore((s) => s.levelProgress);
  const settings = useGameStore((s) => s.settings);
  const startPhonicsLevel = useGameStore((s) => s.startPhonicsLevel);
  const startIslandMode = useGameStore((s) => s.startIslandMode);
  const showToast = useGameStore((s) => s.showToast);

  const [activeTab, setActiveTab] = useState<'PHONICS' | 'ISLANDS'>('PHONICS');

  const progressMap = new Map(levelProgress.map((p) => [p.levelId, p]));

  const handleLaunchPhonics = (level: PhonicsLevel) => {
    audioEngine.playSnapClick();
    void platformBridge.hapticLight();
    startPhonicsLevel(level);
  };

  const handleLaunchIsland = (islandId: string, mode: 'CRAFT' | 'CHOP' | 'BRIDGE' | 'STORY') => {
    audioEngine.playSnapClick();
    void platformBridge.hapticLight();
    startIslandMode(islandId, mode);
  };

  const handlePlayPreviewWord = (text: string, meaningZh: string, audioPath: string) => {
    void platformBridge.hapticLight();
    void audioEngine.playClip(audioPath, text);
    showToast(`🔊 ${text} · ${meaningZh}`);
  };

  return (
    <div className="modal-backdrop" role="dialog" aria-modal="true" aria-label="探索地图">
      <div className="pixel-oak-frame modal-panel">
        <div className="pixel-oak-inner modal-panel-inner">
          <div className="modal-header">
            <h2 className="modal-title">🗺️ 积木群岛探险地图</h2>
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
            <div className="map-tabs" role="tablist" aria-label="地图分类">
              <button
                type="button"
                role="tab"
                aria-selected={activeTab === 'PHONICS'}
                className={`pixel-btn map-tab-btn ${activeTab === 'PHONICS' ? 'pixel-btn-gold' : ''}`}
                onClick={() => {
                  audioEngine.playSnapClick();
                  setActiveTab('PHONICS');
                }}
              >
                🧱 Phonics 自然拼读阶梯
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={activeTab === 'ISLANDS'}
                className={`pixel-btn map-tab-btn ${activeTab === 'ISLANDS' ? 'pixel-btn-green' : ''}`}
                onClick={() => {
                  audioEngine.playSnapClick();
                  setActiveTab('ISLANDS');
                }}
              >
                🏝️ Power Up 1 主题群岛
              </button>
            </div>

            {!curriculum ? (
              <div className="pixel-subcard" style={{ padding: '20px', textAlign: 'center', fontWeight: 800 }}>
                正在加载课程地图...
              </div>
            ) : activeTab === 'PHONICS' ? (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
                {curriculum.phonics.stages.map((stage) => {
                  const stageLevels = curriculum.phonics.levels.filter((lvl) => lvl.stage === stage.stage);
                  return (
                    <section key={stage.stage} className="pixel-subcard phonics-stage-section">
                      <div className="phonics-stage-header">
                        <h3 className="phonics-stage-title">{stage.titleZh}</h3>
                        <span className="pixel-badge pixel-badge--muted">{stage.title}</span>
                      </div>
                      <p className="phonics-stage-desc">{stage.descriptionZh}</p>
                      <div className="phonics-trail-grid">
                        {stageLevels.map((level) => {
                          const prog = progressMap.get(level.levelId);
                          const isCompleted = prog?.status === 'COMPLETED';
                          return (
                            <button
                              key={level.levelId}
                              type="button"
                              className={`pixel-btn phonics-level-card ${isCompleted ? 'pixel-btn-gold' : ''}`}
                              onClick={() => handleLaunchPhonics(level)}
                            >
                              <div className="phonics-level-top">
                                <span className="phonics-level-name">{level.title}</span>
                                {isCompleted ? (
                                  <span className="pixel-badge pixel-badge--green">
                                    ⭐ 已通关{prog && prog.completedCount > 1 ? ` ×${prog.completedCount}` : ''}
                                  </span>
                                ) : (
                                  <span className="pixel-badge pixel-badge--purple">
                                    {getPhonicsModeLabel(level.mode)}
                                  </span>
                                )}
                              </div>
                              <span className="phonics-level-sub">{level.subtitle}</span>
                            </button>
                          );
                        })}
                      </div>
                    </section>
                  );
                })}
              </div>
            ) : (
              <div className="islands-grid">
                {curriculum.islands.map((island) => {
                  const isPinned = settings?.pinnedIslandId === island.islandId;
                  const prog = progressMap.get(island.islandId);
                  const isCompleted = prog?.status === 'COMPLETED';
                  const icon = ISLAND_ICON_MAP[island.iconType] ?? '🏝️';

                  return (
                    <article
                      key={island.islandId}
                      className={`pixel-subcard island-card ${isPinned ? 'island-card--pinned' : ''}`}
                    >
                      <div className="island-card-head">
                        <div className="island-title-wrap">
                          <span
                            className="island-color-dot"
                            style={{ backgroundColor: island.themeColor }}
                            aria-hidden="true"
                          />
                          <div>
                            <h3 className="island-name-zh">
                              {icon} {island.titleZh}
                            </h3>
                            <div className="island-name-en">{island.title}</div>
                          </div>
                        </div>

                        <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-end', gap: '4px' }}>
                          {isPinned && <span className="pixel-badge pixel-badge--green">📌 置顶本周单元</span>}
                          {isCompleted && <span className="pixel-badge">⭐ 已打卡</span>}
                          {!isPinned && !island.isPlayableMvp && (
                            <span className="pixel-badge pixel-badge--muted">Beta 预览</span>
                          )}
                        </div>
                      </div>

                      {island.isPlayableMvp ? (
                        <div className="island-mode-grid">
                          <button
                            type="button"
                            className="pixel-btn pixel-btn-blue island-mode-btn"
                            disabled={!island.craftWords || island.craftWords.length === 0}
                            onClick={() => handleLaunchIsland(island.islandId, 'CRAFT')}
                          >
                            🧱 拼词
                          </button>
                          <button
                            type="button"
                            className="pixel-btn pixel-btn-gold island-mode-btn"
                            disabled={!island.syllableWords || island.syllableWords.length === 0}
                            onClick={() => handleLaunchIsland(island.islandId, 'CHOP')}
                          >
                            ✂️ 切长词
                          </button>
                          <button
                            type="button"
                            className="pixel-btn pixel-btn-green island-mode-btn"
                            disabled={!island.bridgeSentences || island.bridgeSentences.length === 0}
                            onClick={() => handleLaunchIsland(island.islandId, 'BRIDGE')}
                          >
                            🌉 造句桥
                          </button>
                          <button
                            type="button"
                            className="pixel-btn pixel-btn-orange island-mode-btn"
                            disabled={!island.stories || island.stories.length === 0}
                            onClick={() => handleLaunchIsland(island.islandId, 'STORY')}
                          >
                            📖 3D短故事
                          </button>
                        </div>
                      ) : (
                        <>
                          <div className="preview-word-chips">
                            {island.previewWords.map((word) => (
                              <button
                                key={word.text}
                                type="button"
                                className="pixel-chip"
                                onClick={() => handlePlayPreviewWord(word.text, word.meaningZh, word.audio)}
                              >
                                🔊 {word.text} · {word.meaningZh}
                              </button>
                            ))}
                          </div>
                          <p className="beta-note">✨ Beta 完整关卡敬请期待（点单词先听纯正英音）</p>
                        </>
                      )}
                    </article>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
