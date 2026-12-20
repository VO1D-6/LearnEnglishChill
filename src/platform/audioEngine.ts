/**
 * Dual-channel offline audio engine:
 * 1) Web Audio API for ultra-low-latency SFX + pre-decoded short phonemes
 * 2) HTMLAudioElement for offline UK English .m4a words, sentences, and stories
 */

class AudioEngine {
  private ctx: AudioContext | null = null;
  private bufferCache = new Map<string, AudioBuffer>();
  private currentSpeech: HTMLAudioElement | null = null;
  private speechRate: 0.9 | 0.75 = 0.9;
  private bgmVolume = 0.2;
  private bgmTimer: number | null = null;
  private bgmDucked = false;
  private unlocked = false;

  private ensureContext(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return null;
      this.ctx = new AudioCtx();
    }
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume();
    }
    return this.ctx;
  }

  public unlockAudio(): void {
    this.ensureContext();
    this.unlocked = true;
    this.startChillBgmLoop();
  }

  public setSpeechRate(rate: 0.9 | 0.75): void {
    this.speechRate = rate;
  }

  public setBgmVolume(vol: number): void {
    this.bgmVolume = Math.max(0, Math.min(0.5, vol));
  }

  public pauseAll(): void {
    if (this.currentSpeech) {
      this.currentSpeech.pause();
    }
    if (this.bgmTimer !== null) {
      window.clearInterval(this.bgmTimer);
      this.bgmTimer = null;
    }
  }

  public resumeAll(): void {
    if (this.unlocked) {
      this.ensureContext();
      this.startChillBgmLoop();
    }
  }

  /**
   * Gentle marimba/music-box background arpeggio synthesized cleanly via Web Audio (zero external file overhead).
   */
  private startChillBgmLoop(): void {
    if (typeof window === 'undefined' || this.bgmTimer !== null) return;
    const notes = [523.25, 659.25, 783.99, 659.25, 587.33, 659.25, 523.25, 392.0];
    let step = 0;

    this.bgmTimer = window.setInterval(() => {
      if (document.hidden || this.bgmVolume <= 0.01) return;
      const ctx = this.ctx;
      if (!ctx || ctx.state !== 'running') return;
      const freq = notes[step % notes.length];
      step++;
      const vol = (this.bgmDucked ? 0.04 : 0.14) * this.bgmVolume;
      this.playTone(freq, 0.35, 'sine', vol);
    }, 850);
  }

  private playTone(freq: number, durationSec: number, type: OscillatorType, gainPeak: number, delaySec = 0): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime + delaySec;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(Math.max(0.001, gainPeak), now + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + durationSec);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + durationSec + 0.02);
  }

  public playSnapClick(): void {
    this.playTone(640, 0.07, 'triangle', 0.18, 0);
    this.playTone(960, 0.09, 'sine', 0.14, 0.025);
  }

  public playChopSlash(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(720, now);
    osc.frequency.exponentialRampToValueAtTime(210, now + 0.11);
    gain.gain.setValueAtTime(0.12, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.12);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.13);
    this.playTone(880, 0.08, 'triangle', 0.14, 0.04);
  }

  public playGentleBounce(): void {
    this.playTone(320, 0.09, 'sine', 0.12, 0);
    this.playTone(250, 0.11, 'sine', 0.1, 0.06);
  }

  public playBubblePop(): void {
    this.playTone(540, 0.06, 'sine', 0.14, 0);
    this.playTone(810, 0.08, 'sine', 0.12, 0.03);
  }

  public playHopStep(): void {
    this.playTone(460, 0.07, 'triangle', 0.12, 0);
  }

  public playVictoryChime(): void {
    const chord = [523.25, 659.25, 783.99, 1046.5];
    chord.forEach((f, idx) => {
      this.playTone(f, 0.28, 'triangle', 0.16, idx * 0.09);
    });
  }

  public async preloadBuffer(relPath: string): Promise<void> {
    if (!relPath || this.bufferCache.has(relPath)) return;
    const ctx = this.ensureContext();
    if (!ctx) return;
    try {
      const res = await fetch(`./${relPath}`);
      if (!res.ok) return;
      const arr = await res.arrayBuffer();
      const buf = await ctx.decodeAudioData(arr);
      this.bufferCache.set(relPath, buf);
    } catch {
      // Ignore preload errors; playClip handles fallback gracefully.
    }
  }

  public async playClip(relPath: string, fallbackText?: string): Promise<void> {
    if (!relPath) {
      if (fallbackText) this.speakFallback(fallbackText);
      return;
    }

    const cached = this.bufferCache.get(relPath);
    const ctx = this.ensureContext();
    if (cached && ctx) {
      this.bgmDucked = true;
      const src = ctx.createBufferSource();
      src.buffer = cached;
      src.playbackRate.value = relPath.includes('phonemes_uk') ? 1.0 : this.speechRate;
      const gain = ctx.createGain();
      gain.gain.value = 1.0;
      src.connect(gain);
      gain.connect(ctx.destination);
      await new Promise<void>((resolve) => {
        src.onended = () => {
          this.bgmDucked = false;
          resolve();
        };
        src.start();
      });
      return;
    }

    if (this.currentSpeech) {
      this.currentSpeech.pause();
      this.currentSpeech = null;
    }

    this.bgmDucked = true;
    try {
      await new Promise<void>((resolve, reject) => {
        const audio = new Audio(`./${relPath}`);
        audio.playbackRate = relPath.includes('phonemes_uk') ? 1.0 : this.speechRate;
        (audio as HTMLAudioElement & { preservesPitch?: boolean }).preservesPitch = true;
        this.currentSpeech = audio;
        audio.onended = () => {
          this.bgmDucked = false;
          resolve();
        };
        audio.onerror = () => {
          this.bgmDucked = false;
          reject(new Error(`Audio play failed: ${relPath}`));
        };
        const p = audio.play();
        if (p) {
          p.catch((err) => {
            this.bgmDucked = false;
            reject(err);
          });
        }
      });
    } catch {
      this.bgmDucked = false;
      if (fallbackText) {
        this.speakFallback(fallbackText);
      }
    }
  }

  public async playSequence(paths: { path: string; fallbackText?: string }[], gapMs = 180): Promise<void> {
    for (const item of paths) {
      await this.playClip(item.path, item.fallbackText);
      if (gapMs > 0) {
        await new Promise((r) => setTimeout(r, gapMs));
      }
    }
  }

  private speakFallback(text: string): void {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
    try {
      window.speechSynthesis.cancel();
      const utter = new SpeechSynthesisUtterance(text);
      utter.lang = 'en-GB';
      utter.rate = this.speechRate;
      window.speechSynthesis.speak(utter);
    } catch {
      // Ignore synthesis errors
    }
  }
}

export const audioEngine = new AudioEngine();
