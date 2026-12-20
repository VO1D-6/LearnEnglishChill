import { audioEngine } from '../../platform/audioEngine';
import { platformBridge } from '../../platform/platformBridge';

const STAR_POSITIONS = [
  { top: '7%', left: '8%', delay: '0s' },
  { top: '12%', left: '22%', delay: '0.5s' },
  { top: '8%', left: '78%', delay: '0.9s' },
  { top: '15%', left: '90%', delay: '0.3s' },
  { top: '28%', left: '6%', delay: '1.1s' },
  { top: '34%', left: '92%', delay: '0.7s' },
  { top: '62%', left: '9%', delay: '1.4s' },
  { top: '68%', left: '88%', delay: '0.2s' },
  { top: '80%', left: '16%', delay: '0.8s' },
  { top: '76%', left: '72%', delay: '1.2s' }
];

export function BedtimeOverlay(props: { onOpenParent: () => void }) {
  const { onOpenParent } = props;

  const handleReplaySleepy = () => {
    void platformBridge.hapticLight();
    void audioEngine.playClip('audio/sentences_uk/ui_sleepy_bye.m4a', "I'm sleepy! See you tomorrow!");
  };

  return (
    <div className="bedtime-overlay" role="dialog" aria-modal="true" aria-label="护眼晚安模式">
      <div className="bedtime-stars" aria-hidden="true">
        {STAR_POSITIONS.map((star, idx) => (
          <span
            key={idx}
            className="bedtime-star"
            style={{
              top: star.top,
              left: star.left,
              animationDelay: star.delay
            }}
          />
        ))}
      </div>

      <div className="bedtime-top-banner">
        <div className="bedtime-banner-inner">
          <h2 className="bedtime-title-en">🌙 I&apos;m sleepy! See you tomorrow!</h2>
          <p className="bedtime-title-zh">我困啦，明天再来找 Brix 玩吧～</p>
        </div>
      </div>

      <div className="bedtime-footer">
        <button
          type="button"
          className="pixel-btn pixel-btn-blue bedtime-replay-btn"
          onClick={handleReplaySleepy}
        >
          🔊 再听一遍晚安语音
        </button>

        <button
          type="button"
          className="bedtime-parent-btn"
          onClick={() => {
            audioEngine.playSnapClick();
            onOpenParent();
          }}
        >
          🔐 家长续时解锁
        </button>
      </div>
    </div>
  );
}
