import type { Severity } from '../../types/power';

class AlertSoundManager {
  private audioCtx: AudioContext | null = null;

  private ensureContext(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    if (!this.audioCtx) {
      const Ctx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!Ctx) return null;
      this.audioCtx = new Ctx();
    }
    if (this.audioCtx.state === 'suspended') {
      this.audioCtx.resume().catch(() => {});
    }
    return this.audioCtx;
  }

  play(severity: Exclude<Severity, 'normal'>, muted: boolean, volume = 0.35): void {
    if (muted) return;
    const ctx = this.ensureContext();
    if (!ctx) return;

    const now = ctx.currentTime;
    const safeVol = Math.max(0.05, Math.min(1, volume)) * 0.25;

    if (severity === 'critical') {
      // Two crisp descending warning tones
      this.tone(ctx, 880, now, 0.14, safeVol, 'triangle');
      this.tone(ctx, 660, now + 0.18, 0.22, safeVol, 'triangle');
    } else if (severity === 'offline') {
      // Low muted pulse
      this.tone(ctx, 320, now, 0.25, safeVol * 0.85, 'sine');
    } else {
      // Soft single chime for warnings
      this.tone(ctx, 620, now, 0.18, safeVol * 0.75, 'sine');
    }
  }

  private tone(
    ctx: AudioContext,
    freq: number,
    startTime: number,
    duration: number,
    volume: number,
    type: OscillatorType
  ): void {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, startTime);

    gain.gain.setValueAtTime(0.0001, startTime);
    gain.gain.exponentialRampToValueAtTime(volume, startTime + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.0001, startTime + duration);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(startTime);
    osc.stop(startTime + duration + 0.02);
  }
}

export const alertSound = new AlertSoundManager();
