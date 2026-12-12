export class SoundSynth {
  private ctx: AudioContext | null = null;
  private isDisposed = false;

  public unlock(): void {
    if (this.isDisposed) {
      return;
    }
    try {
      if (!this.ctx) {
        const win = window as unknown as {
          AudioContext?: typeof AudioContext;
          webkitAudioContext?: typeof AudioContext;
        };
        const AudioCtor = win.AudioContext ?? win.webkitAudioContext;
        if (!AudioCtor) {
          return;
        }
        this.ctx = new AudioCtor();
      }
      if (this.ctx.state === 'suspended') {
        void this.ctx.resume();
      }
    } catch {
      // AudioContext unavailable or blocked
    }
  }

  public playScanComplete(): void {
    if (this.isDisposed || !this.ctx || this.ctx.state !== 'running') {
      return;
    }
    const now = this.ctx.currentTime;
    this.triggerTone(523.25, now, 0.14, 0.1);
    this.triggerTone(783.99, now + 0.08, 0.16, 0.1);
    this.triggerTone(1046.5, now + 0.17, 0.22, 0.11);
  }

  public playUpgrade(): void {
    if (this.isDisposed || !this.ctx || this.ctx.state !== 'running') {
      return;
    }
    const now = this.ctx.currentTime;
    this.triggerTone(440.0, now, 0.11, 0.08);
    this.triggerTone(659.25, now + 0.08, 0.15, 0.09);
  }

  public dispose(): void {
    if (this.isDisposed) {
      return;
    }
    this.isDisposed = true;
    if (this.ctx) {
      void this.ctx.close().catch(() => {});
      this.ctx = null;
    }
  }

  private triggerTone(
    frequencyHz: number,
    startTime: number,
    durationSec: number,
    peakGain: number
  ): void {
    if (!this.ctx) {
      return;
    }
    try {
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(frequencyHz, startTime);

      gain.gain.setValueAtTime(0.0001, startTime);
      gain.gain.exponentialRampToValueAtTime(peakGain, startTime + 0.018);
      gain.gain.exponentialRampToValueAtTime(0.0001, startTime + durationSec);

      osc.connect(gain);
      gain.connect(this.ctx.destination);

      osc.start(startTime);
      osc.stop(startTime + durationSec + 0.02);
    } catch {
      // Ignore transient Web Audio scheduling errors
    }
  }
}
