// Sound effects synthesised with WebAudio (GDD §13.5). No audio files are needed.

export type SfxKey =
  | 'sfx_pick'
  | 'sfx_place'
  | 'sfx_invalid'
  | 'sfx_clear_1'
  | 'sfx_clear_2'
  | 'sfx_clear_3'
  | 'sfx_clear_4'
  | 'sfx_perfect'
  | 'sfx_click'
  | 'sfx_lose';

type Wave = OscillatorType;

interface Tone {
  wave: Wave;
  from: number;
  to?: number;
  start: number;
  dur: number;
  gain: number;
}

const NOTE = { C5: 523.25, E5: 659.25, G5: 783.99, C6: 1046.5, E6: 1318.5, G6: 1567.98 };
const ARP = [NOTE.C5, NOTE.E5, NOTE.G5, NOTE.C6, NOTE.E6, NOTE.G6];

function arpeggio(count: number, step: number, wave: Wave, gain: number): Tone[] {
  return ARP.slice(0, count).map((f, i) => ({ wave, from: f, start: i * step, dur: 0.16, gain }));
}

const SOUNDS: Record<SfxKey, Tone[]> = {
  sfx_pick: [{ wave: 'sine', from: 600, to: 900, start: 0, dur: 0.06, gain: 0.25 }],
  sfx_place: [{ wave: 'triangle', from: 240, to: 110, start: 0, dur: 0.1, gain: 0.45 }],
  sfx_invalid: [
    { wave: 'square', from: 150, start: 0, dur: 0.07, gain: 0.12 },
    { wave: 'square', from: 120, start: 0.09, dur: 0.09, gain: 0.12 },
  ],
  // Higher tone and more notes for more lines (GDD §13.5)
  sfx_clear_1: arpeggio(2, 0.05, 'sine', 0.3),
  sfx_clear_2: arpeggio(3, 0.05, 'sine', 0.3),
  sfx_clear_3: arpeggio(4, 0.045, 'triangle', 0.3),
  sfx_clear_4: arpeggio(6, 0.04, 'triangle', 0.32),
  sfx_perfect: [
    ...arpeggio(6, 0.06, 'sine', 0.3),
    { wave: 'sine', from: NOTE.C6, start: 0.36, dur: 0.5, gain: 0.25 },
  ],
  sfx_click: [{ wave: 'sine', from: 1200, to: 900, start: 0, dur: 0.035, gain: 0.2 }],
  sfx_lose: [
    { wave: 'sawtooth', from: 420, to: 90, start: 0, dur: 0.7, gain: 0.18 },
    { wave: 'sine', from: 210, to: 60, start: 0.05, dur: 0.7, gain: 0.2 },
  ],
};

export class AudioService {
  muted = false;
  volume: number;
  /** Last played keys (newest last), exposed to the test API. */
  readonly played: SfxKey[] = [];
  private ctx: AudioContext | null = null;

  constructor(volume = 0.8) {
    this.volume = volume;
  }

  get unlocked(): boolean {
    return this.ctx !== null && this.ctx.state === 'running';
  }

  /** Must be called from a user gesture (the first tap on S-01 unlocks audio in the browser). */
  unlock(): void {
    try {
      if (!this.ctx) {
        const Ctor =
          window.AudioContext ??
          (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
        if (!Ctor) return;
        this.ctx = new Ctor();
      }
      if (this.ctx.state === 'suspended') void this.ctx.resume();
    } catch {
      this.ctx = null;
    }
  }

  toggleMute(): boolean {
    this.muted = !this.muted;
    return this.muted;
  }

  play(key: SfxKey): void {
    if (this.muted) return;
    this.played.push(key);
    if (this.played.length > 50) this.played.shift();
    const ctx = this.ctx;
    if (!ctx || ctx.state !== 'running') return;
    const t0 = ctx.currentTime + 0.005;
    for (const tone of SOUNDS[key]) {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = tone.wave;
      osc.frequency.setValueAtTime(tone.from, t0 + tone.start);
      if (tone.to) osc.frequency.exponentialRampToValueAtTime(tone.to, t0 + tone.start + tone.dur);
      const peak = tone.gain * this.volume;
      g.gain.setValueAtTime(0.0001, t0 + tone.start);
      g.gain.exponentialRampToValueAtTime(peak, t0 + tone.start + 0.008);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + tone.start + tone.dur);
      osc.connect(g).connect(ctx.destination);
      osc.start(t0 + tone.start);
      osc.stop(t0 + tone.start + tone.dur + 0.02);
    }
  }
}
