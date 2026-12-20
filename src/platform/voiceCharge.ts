export interface VoiceChargeCallbacks {
  onLevel: (normalizedLevel: number, chargeProgress: number) => void;
  onCharged: (recordedBlobUrl: string | null) => void;
  onFallbackQuiet: (reason: string) => void;
}

/**
 * Zero-stress microphone volume charge & in-memory playback comparison.
 * Measures RMS energy relative to ambient floor (0.45s of speech fills bottle).
 * Never scores pronunciation harshly and falls back seamlessly if mic is unavailable.
 */
export class VoiceChargeSession {
  private stream: MediaStream | null = null;
  private ctx: AudioContext | null = null;
  private analyser: AnalyserNode | null = null;
  private recorder: MediaRecorder | null = null;
  private chunks: Blob[] = [];
  private rafId: number | null = null;
  private running = false;
  private lastBlobUrl: string | null = null;

  public async start(callbacks: VoiceChargeCallbacks): Promise<boolean> {
    this.stop();
    if (
      typeof navigator === 'undefined' ||
      !navigator.mediaDevices ||
      !navigator.mediaDevices.getUserMedia
    ) {
      callbacks.onFallbackQuiet('当前环境不支持麦克风，已为你切换为点击充能模式');
      return false;
    }

    try {
      this.stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    } catch {
      callbacks.onFallbackQuiet('未开启麦克风权限，点魔药瓶也能轻松充能哦');
      return false;
    }

    const AudioCtx =
      window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    this.ctx = new AudioCtx();
    const src = this.ctx.createMediaStreamSource(this.stream);
    this.analyser = this.ctx.createAnalyser();
    this.analyser.fftSize = 512;
    src.connect(this.analyser);

    this.chunks = [];
    if (typeof MediaRecorder !== 'undefined') {
      try {
        this.recorder = new MediaRecorder(this.stream);
        this.recorder.ondataavailable = (ev) => {
          if (ev.data.size > 0) this.chunks.push(ev.data);
        };
        this.recorder.start();
      } catch {
        this.recorder = null;
      }
    }

    const samples = new Uint8Array(this.analyser.fftSize);
    const startTs = performance.now();
    let baselineSum = 0;
    let baselineCount = 0;
    let ambientFloor = 0.015;
    let charge = 0;
    let lastTick = startTs;
    this.running = true;

    const tick = (now: number) => {
      if (!this.running || !this.analyser) return;
      const dt = Math.min(0.1, (now - lastTick) / 1000);
      lastTick = now;

      this.analyser.getByteTimeDomainData(samples);
      let sq = 0;
      for (let i = 0; i < samples.length; i++) {
        const centered = (samples[i] - 128) / 128;
        sq += centered * centered;
      }
      const rms = Math.sqrt(sq / samples.length);

      // First 280ms samples ambient room noise floor
      if (now - startTs < 280) {
        baselineSum += rms;
        baselineCount++;
        ambientFloor = Math.max(0.012, baselineSum / Math.max(1, baselineCount));
      }

      const threshold = Math.max(0.028, ambientFloor * 1.85);
      const norm = Math.min(1, Math.max(0, (rms - ambientFloor) / 0.14));

      if (rms >= threshold) {
        // ~0.45s of gentle speech charges to 100%
        charge = Math.min(1, charge + dt / 0.45);
      } else {
        charge = Math.max(0, charge - dt * 0.15);
      }

      callbacks.onLevel(norm, charge);

      if (charge >= 1 || now - startTs > 4200) {
        this.finishWithRecording(callbacks);
        return;
      }

      this.rafId = requestAnimationFrame(tick);
    };

    this.rafId = requestAnimationFrame(tick);
    return true;
  }

  private finishWithRecording(callbacks: VoiceChargeCallbacks): void {
    this.running = false;
    if (this.rafId !== null) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }

    const finalize = () => {
      if (this.lastBlobUrl) {
        URL.revokeObjectURL(this.lastBlobUrl);
        this.lastBlobUrl = null;
      }
      if (this.chunks.length > 0) {
        const blob = new Blob(this.chunks, { type: this.recorder?.mimeType || 'audio/webm' });
        this.lastBlobUrl = URL.createObjectURL(blob);
      }
      this.releaseMedia();
      callbacks.onCharged(this.lastBlobUrl);
    };

    if (this.recorder && this.recorder.state !== 'inactive') {
      this.recorder.onstop = finalize;
      try {
        this.recorder.stop();
      } catch {
        finalize();
      }
    } else {
      finalize();
    }
  }

  public stop(): void {
    this.running = false;
    if (this.rafId !== null) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
    if (this.recorder && this.recorder.state !== 'inactive') {
      try {
        this.recorder.stop();
      } catch {
        // Ignore stop errors
      }
    }
    this.releaseMedia();
  }

  public dispose(): void {
    this.stop();
    if (this.lastBlobUrl) {
      URL.revokeObjectURL(this.lastBlobUrl);
      this.lastBlobUrl = null;
    }
  }

  private releaseMedia(): void {
    if (this.stream) {
      for (const t of this.stream.getTracks()) t.stop();
      this.stream = null;
    }
    if (this.ctx) {
      void this.ctx.close();
      this.ctx = null;
    }
    this.analyser = null;
    this.recorder = null;
  }
}
