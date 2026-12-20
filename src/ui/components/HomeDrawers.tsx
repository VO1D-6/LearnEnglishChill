import { useGameStore } from '../../domain/useGameStore';
import { audioEngine } from '../../platform/audioEngine';
import { platformBridge } from '../../platform/platformBridge';
import type { BaseplateBlockRecord } from '../../storage/db';

interface PropMeta {
  emoji: string;
  labelZh: string;
  audioPath: string;
  speakText: string;
}

const PROP_META_MAP: Record<string, PropMeta> = {
  bed: { emoji: '🛏️', labelZh: '红色小床', audioPath: 'audio/words_uk/bed.m4a', speakText: 'bed' },
  lamp: { emoji: '💡', labelZh: '暖光台灯', audioPath: 'audio/words_uk/lamp.m4a', speakText: 'lamp' },
  cake: { emoji: '🍰', labelZh: '草莓蛋糕桌', audioPath: 'audio/words_uk/cake.m4a', speakText: 'cake' },
  duck: { emoji: '🦆', labelZh: '小黄鸭', audioPath: 'audio/words_uk/duck.m4a', speakText: 'duck' },
  desk: { emoji: '🪵', labelZh: '橡木小课桌', audioPath: 'audio/words_uk/desk.m4a', speakText: 'desk' },
  sheep: { emoji: '🐑', labelZh: '像素小绵羊', audioPath: 'audio/words_uk/sheep.m4a', speakText: 'sheep' },
  elephant: { emoji: '🐘', labelZh: '方块小象', audioPath: 'audio/words_uk/elephant.m4a', speakText: 'elephant' },
  basketball: { emoji: '🏀', labelZh: '像素篮球', audioPath: 'audio/words_uk/basketball.m4a', speakText: 'basketball' },
  chest: { emoji: '🧰', labelZh: '生日宝箱', audioPath: 'audio/words_uk/box.m4a', speakText: 'box' },
  paint_bucket: { emoji: '🎨', labelZh: '彩色颜料桶', audioPath: '', speakText: 'paint bucket' },
  crown_hat: { emoji: '👑', labelZh: '小王冠', audioPath: 'audio/words_uk/hat.m4a', speakText: 'crown' },
  glasses_hat: { emoji: '🕶️', labelZh: '萌宠眼镜', audioPath: 'audio/words_uk/hat.m4a', speakText: 'glasses' }
};

function findRandomFreeCoord(
  blocks: BaseplateBlockRecord[],
  target: BaseplateBlockRecord
): { x: number; z: number } {
  const occupied = new Set(
    blocks
      .filter((b) => b.placed && b.instanceId !== target.instanceId)
      .map((b) => `${b.gridX},${b.gridZ}`)
  );

  const preferred: { x: number; z: number }[] = [];
  const fallback: { x: number; z: number }[] = [];

  for (let z = -3; z <= 3; z += 1) {
    for (let x = -3; x <= 3; x += 1) {
      if (Math.abs(x) <= 1 && Math.abs(z) <= 1) continue;
      if (x === -2 && z === -2) continue; // Keep corner oak tree clear
      if (occupied.has(`${x},${z}`)) continue;
      const isSameSpot = x === target.gridX && z === target.gridZ;
      if (!isSameSpot) {
        preferred.push({ x, z });
      } else {
        fallback.push({ x, z });
      }
    }
  }

  const pool = preferred.length > 0 ? preferred : fallback;
  if (pool.length === 0) {
    return { x: target.gridX, z: target.gridZ };
  }
  return pool[Math.floor(Math.random() * pool.length)];
}

export function MyBlocksDrawer(props: { onClose: () => void }) {
  const { onClose } = props;
  const baseplateBlocks = useGameStore((s) => s.baseplateBlocks);
  const toggleBaseplateProp = useGameStore((s) => s.toggleBaseplateProp);
  const moveBaseplateProp = useGameStore((s) => s.moveBaseplateProp);
  const showToast = useGameStore((s) => s.showToast);

  const handlePlayPropAudio = (block: BaseplateBlockRecord) => {
    const meta = PROP_META_MAP[block.propId];
    const audioPath = meta?.audioPath ?? '';
    const speakText = meta?.speakText ?? block.label;
    void platformBridge.hapticLight();
    void audioEngine.playClip(audioPath, speakText);
    showToast(`🔊 ${speakText} · ${meta?.labelZh ?? block.label}`);
  };

  const handleShufflePosition = (block: BaseplateBlockRecord) => {
    const next = findRandomFreeCoord(baseplateBlocks, block);
    void platformBridge.hapticLight();
    void moveBaseplateProp(block.instanceId, next.x, next.z);
    const meta = PROP_META_MAP[block.propId];
    showToast(`🎲 已把 ${meta?.labelZh ?? block.label} 搬到新位置 (${next.x}, ${next.z})`);
  };

  return (
    <div
      className="drawer-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label="我的小岛积木"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="pixel-oak-frame drawer-panel">
        <div className="pixel-oak-inner drawer-panel-inner">
          <div className="modal-header">
            <h2 className="modal-title">🧱 我的小岛积木摆件</h2>
            <button
              type="button"
              className="pixel-btn pixel-btn-oak modal-close-btn"
              onClick={() => {
                audioEngine.playSnapClick();
                onClose();
              }}
            >
              ✕ 收起
            </button>
          </div>

          <div className="modal-body scrollable-panel">
            <div className="drawer-grid">
              {baseplateBlocks.map((block) => {
                const meta = PROP_META_MAP[block.propId];
                const emoji = meta?.emoji ?? '📦';
                const labelZh = meta?.labelZh ?? block.label;

                return (
                  <div key={block.instanceId} className="pixel-subcard block-item-card">
                    <div className="block-item-header">
                      <button
                        type="button"
                        className="pixel-chip"
                        style={{ flex: 1, justifyContent: 'flex-start', minHeight: '52px' }}
                        onClick={() => handlePlayPropAudio(block)}
                      >
                        <span className="block-item-title">
                          <span>{emoji}</span>
                          <span>{labelZh}</span>
                        </span>
                      </button>
                      <button
                        type="button"
                        className="pixel-chip"
                        style={{ minWidth: '52px', minHeight: '52px' }}
                        onClick={() => handlePlayPropAudio(block)}
                        aria-label={`听 ${block.label} 英文发音`}
                      >
                        🔊
                      </button>
                    </div>

                    <div className="block-item-actions">
                      <button
                        type="button"
                        className={`pixel-btn drawer-action-btn ${block.placed ? 'pixel-btn-green' : ''}`}
                        onClick={() => {
                          void platformBridge.hapticLight();
                          void toggleBaseplateProp(block.instanceId);
                        }}
                      >
                        {block.placed ? '✓ 已摆上岛' : '＋ 放到岛上'}
                      </button>
                      <button
                        type="button"
                        className="pixel-btn pixel-btn-gold drawer-action-btn"
                        onClick={() => handleShufflePosition(block)}
                      >
                        🎲 换个位置
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

interface HatOption {
  hatId: string | null;
  emoji: string;
  labelZh: string;
  labelEn: string;
}

const HAT_OPTIONS: HatOption[] = [
  { hatId: null, emoji: '🦕', labelZh: '不戴帽子', labelEn: 'No Hat' },
  { hatId: 'explorer_cap', emoji: '🧢', labelZh: '探险小帽', labelEn: 'Explorer Cap' },
  { hatId: 'crown_hat', emoji: '👑', labelZh: '金色小王冠', labelEn: 'Gold Crown' },
  { hatId: 'glasses_hat', emoji: '🕶️', labelZh: '酷炫蓝镜框', labelEn: 'Cool Glasses' }
];

export function DressUpDrawer(props: { onClose: () => void }) {
  const { onClose } = props;
  const buddy = useGameStore((s) => s.buddy);
  const equipHat = useGameStore((s) => s.equipHat);
  const showToast = useGameStore((s) => s.showToast);

  const equippedHatId = buddy?.equippedHatId ?? null;

  const handleEquip = (option: HatOption) => {
    void platformBridge.hapticLight();
    void equipHat(option.hatId);
    if (option.hatId) {
      void audioEngine.playClip('audio/words_uk/hat.m4a', option.labelEn);
      showToast(`🎩 Brix 戴上了「${option.labelZh}」！`);
    } else {
      showToast('🦕 Brix 取下了小帽子');
    }
  };

  return (
    <div
      className="drawer-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label="给 Brix 换装"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="pixel-oak-frame drawer-panel">
        <div className="pixel-oak-inner drawer-panel-inner">
          <div className="modal-header">
            <h2 className="modal-title">🎩 给小恐龙 Brix 换装</h2>
            <button
              type="button"
              className="pixel-btn pixel-btn-oak modal-close-btn"
              onClick={() => {
                audioEngine.playSnapClick();
                onClose();
              }}
            >
              ✕ 收起
            </button>
          </div>

          <div className="modal-body scrollable-panel">
            <div className="hat-grid">
              {HAT_OPTIONS.map((option) => {
                const isEquipped = equippedHatId === option.hatId;
                return (
                  <button
                    key={option.hatId ?? 'none'}
                    type="button"
                    className={`pixel-btn hat-option-card ${isEquipped ? 'hat-option-card--equipped' : ''}`}
                    onClick={() => handleEquip(option)}
                  >
                    <span className="hat-emoji">{option.emoji}</span>
                    <span style={{ fontSize: '17px', fontWeight: 900 }}>{option.labelZh}</span>
                    <span style={{ fontSize: '13px', fontWeight: 700, color: 'var(--ink-muted)' }}>
                      {isEquipped ? '✓ 当前佩戴' : option.labelEn}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
