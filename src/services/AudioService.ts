// Sound effects (GDD §13.5): Kenney samples (CC0, see CREDITS.md) in src/assets/audio, .ogg with
// an .mp3 fallback for Safari, loaded on S-01 and played through Phaser's sound manager (D-64).
import type Phaser from 'phaser';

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

/** File name in src/assets/audio, without the extension. */
export type SfxFile =
  'sfx_pick' | 'sfx_place' | 'sfx_invalid' | 'sfx_clear' | 'sfx_perfect' | 'sfx_click' | 'sfx_lose';

export interface SfxDef {
  file: SfxFile;
  /** Brings the file to the common loudness level (GDD §13.5: all sounds on one level). */
  gain: number;
  /** Pitch shift in cents. */
  detune?: number;
}

const CLEAR_GAIN = 0.39;

export const SFX: Record<SfxKey, SfxDef> = {
  sfx_pick: { file: 'sfx_pick', gain: 0.67 },
  sfx_place: { file: 'sfx_place', gain: 0.71 },
  sfx_invalid: { file: 'sfx_invalid', gain: 0.61 },
  // One sample, a higher note for more lines (GDD §13.5): +0, +2, +4, +7 semitones.
  sfx_clear_1: { file: 'sfx_clear', gain: CLEAR_GAIN },
  sfx_clear_2: { file: 'sfx_clear', gain: CLEAR_GAIN, detune: 200 },
  sfx_clear_3: { file: 'sfx_clear', gain: CLEAR_GAIN, detune: 400 },
  sfx_clear_4: { file: 'sfx_clear', gain: CLEAR_GAIN, detune: 700 },
  sfx_perfect: { file: 'sfx_perfect', gain: 0.43 },
  sfx_click: { file: 'sfx_click', gain: 0.88 },
  sfx_lose: { file: 'sfx_lose', gain: 0.43 },
};

export const SFX_FILES: readonly SfxFile[] = [...new Set(Object.values(SFX).map((d) => d.file))];

// `?no-inline`: Vite must not turn small files into data: URIs, because Phaser takes a data: URI
// without checking the format, which would break the .mp3 fallback.
const URLS = import.meta.glob<string>('../assets/audio/*.{ogg,mp3}', {
  eager: true,
  query: '?no-inline',
  import: 'default',
});

/** Phaser loader URLs of one file, .ogg first. */
export function sfxUrls(file: SfxFile): { type: string; url: string }[] {
  return (['ogg', 'mp3'] as const).flatMap((type) => {
    const url = URLS[`../assets/audio/${file}.${type}`];
    return url ? [{ type, url }] : [];
  });
}

type SoundManager = Phaser.Sound.BaseSoundManager & { context?: AudioContext };

export class AudioService {
  muted = false;
  volume: number;
  /** Last played keys (newest last), exposed to the test API. */
  readonly played: SfxKey[] = [];
  private sound: SoundManager | null = null;

  constructor(volume = 0.8) {
    this.volume = volume;
  }

  /** Queues the sound files on the S-01 loader and keeps the game's sound manager. */
  load(scene: Phaser.Scene): void {
    this.sound = scene.sound as SoundManager;
    for (const file of SFX_FILES) {
      if (!scene.cache.audio.exists(file)) scene.load.audio(file, sfxUrls(file));
    }
  }

  get unlocked(): boolean {
    const s = this.sound;
    if (!s) return false;
    return s.context ? s.context.state === 'running' : !s.locked;
  }

  /** Called from a user gesture (the first tap on S-01); Phaser also unlocks on its own. */
  unlock(): void {
    const c = this.sound?.context;
    if (c && c.state === 'suspended') c.resume().catch(() => undefined);
  }

  toggleMute(): boolean {
    this.muted = !this.muted;
    if (this.muted) this.sound?.stopAll();
    return this.muted;
  }

  play(key: SfxKey): void {
    if (this.muted) return;
    this.played.push(key);
    if (this.played.length > 50) this.played.shift();
    const s = this.sound;
    const def = SFX[key];
    // Sounds asked for before the first tap are dropped, not queued until the unlock.
    if (!s || !this.unlocked || !s.game.cache.audio.exists(def.file)) return;
    s.play(def.file, { volume: def.gain * this.volume, detune: def.detune ?? 0 });
  }
}
