import { useEffect, useRef, useState } from 'react';
import { audioEngine } from '../../platform/audioEngine';
import { platformBridge } from '../../platform/platformBridge';
import { VoiceChargeSession } from '../../platform/voiceCharge';

export function VoiceChargeCard(props: {
  wordText: string;
  audioWord: string;
  quietMode: boolean;
  onCharged: () => void;
  onToggleQuiet: () => void;
}) {
  const { wordText, audioWord, quietMode, onCharged, onToggleQuiet } = props;

  const [chargeProgress, setChargeProgress] = useState(0);
  const [micLevel, setMicLevel] = useState(0);
  const [isListening, setIsListening] = useState(false);
  const [isCharged, setIsCharged] = useState(false);
  const [recordedBlobUrl, setRecordedBlobUrl] = useState<string | null>(null);
  const [quietTapCount, setQuietTapCount] = useState(0);
  const [micFallback, setMicFallback] = useState(false);
  const [fallbackNote, setFallbackNote] = useState<string | null>(null);

  const sessionRef = useRef<VoiceChargeSession | null>(null);
  const myVoiceAudioRef = useRef<HTMLAudioElement | null>(null);
  const onChargedRef = useRef(onCharged);
  const hasNotifiedRef = useRef(false);
  const generationRef = useRef(0);

  useEffect(() => {
    onChargedRef.current = onCharged;
  }, [onCharged]);

  // Reset charge state whenever wordText changes
  useEffect(() => {
    generationRef.current += 1;
    sessionRef.current?.stop();
    if (myVoiceAudioRef.current) {
      myVoiceAudioRef.current.pause();
      myVoiceAudioRef.current = null;
    }

    hasNotifiedRef.current = false;
    setChargeProgress(0);
    setMicLevel(0);
    setIsListening(false);
    setIsCharged(false);
    setRecordedBlobUrl(null);
    setQuietTapCount(0);
    setMicFallback(false);
    setFallbackNote(null);
  }, [wordText]);

  // Stop active mic session if quiet mode turns on
  useEffect(() => {
    if (quietMode && isListening) {
      generationRef.current += 1;
      sessionRef.current?.stop();
      setIsListening(false);
      setMicLevel(0);
    }
  }, [quietMode, isListening]);

  // Dispose VoiceChargeSession on unmount
  useEffect(() => {
    const session = new VoiceChargeSession();
    sessionRef.current = session;
    return () => {
      generationRef.current += 1;
      session.dispose();
      if (myVoiceAudioRef.current) {
        myVoiceAudioRef.current.pause();
        myVoiceAudioRef.current = null;
      }
    };
  }, []);

  const isTapMode = quietMode || micFallback;
  const liquidPercent = Math.round(15 + Math.max(0, Math.min(1, chargeProgress)) * 85);

  const notifyChargedOnce = () => {
    if (hasNotifiedRef.current) return;
    hasNotifiedRef.current = true;
    onChargedRef.current();
  };

  const handleTapCharge = () => {
    audioEngine.playBubblePop();
    void platformBridge.hapticLight();

    if (isCharged) return;

    const nextCount = Math.min(3, quietTapCount + 1);
    setQuietTapCount(nextCount);
    setChargeProgress(nextCount / 3);

    if (nextCount >= 3) {
      setIsCharged(true);
      void platformBridge.hapticSuccess();
      notifyChargedOnce();
    }
  };

  const handleSayIt = async () => {
    if (isTapMode) {
      handleTapCharge();
      return;
    }
    if (isListening) return;

    const session = sessionRef.current ?? new VoiceChargeSession();
    sessionRef.current = session;

    const runGen = generationRef.current;
    setIsListening(true);
    setChargeProgress(0);
    setMicLevel(0);
    void platformBridge.hapticLight();

    await session.start({
      onLevel: (normalizedLevel, progress) => {
        if (runGen !== generationRef.current) return;
        setMicLevel(normalizedLevel);
        setChargeProgress(progress);
      },
      onCharged: (blobUrl) => {
        if (runGen !== generationRef.current) return;
        setIsListening(false);
        setMicLevel(0);
        setChargeProgress(1);
        setIsCharged(true);
        setRecordedBlobUrl(blobUrl);
        audioEngine.playBubblePop();
        void platformBridge.hapticSuccess();
        notifyChargedOnce();
      },
      onFallbackQuiet: (reason) => {
        if (runGen !== generationRef.current) return;
        setIsListening(false);
        setMicLevel(0);
        setMicFallback(true);
        setFallbackNote(reason);
      }
    });
  };

  const handleListen = () => {
    void platformBridge.hapticLight();
    void audioEngine.playClip(audioWord, wordText);
  };

  const handlePlayMyVoice = () => {
    if (!recordedBlobUrl) return;
    void platformBridge.hapticLight();
    if (myVoiceAudioRef.current) {
      myVoiceAudioRef.current.pause();
    }
    const audio = new Audio(recordedBlobUrl);
    myVoiceAudioRef.current = audio;
    void audio.play().catch(() => {
      // Ignore playback error if browser blocks autoplay
    });
  };

  const handlePotionBottleClick = () => {
    if (isTapMode) {
      handleTapCharge();
      return;
    }
    if (!isListening && !isCharged) {
      void handleSayIt();
    }
  };

  let promptMessage = '点一下 Say it! 大声读出来就能充能';
  if (isCharged) {
    promptMessage = '✨ 魔法药水已满格！太棒啦！';
  } else if (isTapMode) {
    promptMessage = `安静模式：连点魔药瓶 3 次充能！（${quietTapCount}/3）`;
  } else if (isListening) {
    promptMessage = micLevel > 0.2 ? '🌈 声音超棒！继续充能中...' : '🎙️ 正在听你读... 大声说出这个词！';
  }

  return (
    <aside className="pixel-oak-frame voice-charge-card hud-interactive" aria-label="Sound Potion Voice Charge">
      <div className="pixel-oak-inner voice-charge-inner">
        <div className="voice-card-header">
          <div className="voice-word-title">
            <span className="voice-word-kicker">🧪 魔药读词充能</span>
            <span className="voice-word-text">{wordText}</span>
          </div>
          <button
            type="button"
            className={`voice-quiet-toggle ${quietMode ? 'voice-quiet-toggle--active' : ''}`}
            onClick={() => {
              audioEngine.playSnapClick();
              onToggleQuiet();
            }}
            aria-pressed={quietMode}
            title="切换安静模式"
          >
            {quietMode ? '🤫 安静' : '🎙️ 声控'}
          </button>
        </div>

        <div className="potion-stage">
          <button
            type="button"
            className={[
              'potion-bottle-btn',
              isListening ? 'potion-bottle-btn--listening' : '',
              isCharged ? 'potion-bottle-btn--charged' : ''
            ]
              .filter(Boolean)
              .join(' ')}
            onClick={handlePotionBottleClick}
            aria-label={isTapMode ? '点击魔药瓶充能' : 'Sound Potion Bottle'}
          >
            <span className="potion-cork" />
            <span className="potion-neck" />
            <span className="potion-glass">
              <span
                className="potion-liquid"
                style={{
                  height: `${liquidPercent}%`,
                  filter: isListening ? `brightness(${1 + micLevel * 0.28})` : undefined
                }}
              >
                <span className="potion-wave" />
                <span className="potion-bubble potion-bubble--1" />
                <span className="potion-bubble potion-bubble--2" />
                <span className="potion-bubble potion-bubble--3" />
                {(isListening || isCharged || chargeProgress > 0.3) && (
                  <span className="potion-bubble potion-bubble--4" />
                )}
              </span>
              <span className="potion-glass-shine" />
              <span className="potion-percent-tag">{liquidPercent}%</span>
            </span>
          </button>

          <p className={`voice-prompt-tip ${isCharged ? 'voice-prompt-tip--charged' : ''}`}>{promptMessage}</p>
          {fallbackNote && !quietMode && (
            <p className="voice-prompt-tip" style={{ minHeight: 'auto', fontSize: '12px' }}>
              {fallbackNote}
            </p>
          )}
        </div>

        <button
          type="button"
          className="pixel-btn pixel-btn-orange voice-say-btn"
          onClick={() => void handleSayIt()}
        >
          {isTapMode
            ? isCharged
              ? '✨ Say it! 已满格'
              : `🧪 Say it! (${quietTapCount}/3)`
            : isListening
              ? '🎙️ 聆听中...'
              : '🗣️ Say it!'}
        </button>

        <div className="voice-sub-actions">
          <button type="button" className="pixel-btn pixel-btn-blue voice-sub-btn" onClick={handleListen}>
            🔊 Listen
          </button>
          <button
            type="button"
            className="pixel-btn pixel-btn-gold voice-sub-btn"
            onClick={handlePlayMyVoice}
            disabled={!recordedBlobUrl}
          >
            🎧 My Voice
          </button>
        </div>
      </div>
    </aside>
  );
}
