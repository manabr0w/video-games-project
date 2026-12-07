import { describe, expect, it } from 'vitest';
import type Phaser from 'phaser';
import {
  AudioService,
  SFX,
  SFX_FILES,
  sfxUrls,
  type SfxKey,
} from '../../src/services/AudioService';

interface Call {
  key: string;
  config: { volume: number; detune: number };
}

/** Minimal stand-in for Phaser's WebAudio sound manager and scene. */
function fakeScene(state: AudioContextState = 'running', cached = true) {
  const calls: Call[] = [];
  const queued: string[] = [];
  let stopped = 0;
  const context = {
    state,
    resume: () => {
      context.state = 'running';
      return Promise.resolve();
    },
  };
  const sound = {
    context,
    locked: false,
    game: { cache: { audio: { exists: () => cached } } },
    play: (key: string, config: Call['config']) => {
      calls.push({ key, config });
      return true;
    },
    stopAll: () => {
      stopped++;
    },
  };
  const scene = {
    sound,
    cache: { audio: { exists: () => false } },
    load: { audio: (key: string) => queued.push(key) },
  } as unknown as Phaser.Scene;
  return { scene, calls, queued, context, stopped: () => stopped };
}

describe('Sound files (GDD §13.5)', () => {
  it('every file has an .ogg and an .mp3 fallback, .ogg first', () => {
    for (const file of SFX_FILES) {
      expect(
        sfxUrls(file).map((u) => u.type),
        file,
      ).toEqual(['ogg', 'mp3']);
    }
  });

  it('gains keep every sound at or below full scale', () => {
    for (const [key, def] of Object.entries(SFX)) {
      expect(def.gain, key).toBeGreaterThan(0);
      expect(def.gain, key).toBeLessThanOrEqual(1);
    }
  });

  it('sfx_clear_1…4 share one sample and get higher with more lines', () => {
    const clears = [1, 2, 3, 4].map((n) => SFX[`sfx_clear_${n}` as SfxKey]);
    expect(new Set(clears.map((d) => d.file)).size).toBe(1);
    const cents = clears.map((d) => d.detune ?? 0);
    for (let i = 1; i < cents.length; i++) expect(cents[i]!).toBeGreaterThan(cents[i - 1]!);
  });
});

describe('AudioService', () => {
  it('queues each file once on the loader', () => {
    const f = fakeScene();
    new AudioService().load(f.scene);
    expect(f.queued).toEqual([...SFX_FILES]);
    expect(new Set(f.queued).size).toBe(f.queued.length);
  });

  it('plays the mapped file with gain × volume and detune', () => {
    const f = fakeScene();
    const audio = new AudioService(0.5);
    audio.load(f.scene);
    audio.play('sfx_clear_4');
    expect(f.calls).toEqual([
      {
        key: 'sfx_clear',
        config: { volume: SFX.sfx_clear_4.gain * 0.5, detune: SFX.sfx_clear_4.detune },
      },
    ]);
    expect(audio.played).toEqual(['sfx_clear_4']);
  });

  it('logs but does not play before the first tap; unlock() resumes the context', async () => {
    const f = fakeScene('suspended');
    const audio = new AudioService();
    audio.load(f.scene);
    expect(audio.unlocked).toBe(false);
    audio.play('sfx_click');
    expect(f.calls).toEqual([]);
    expect(audio.played).toEqual(['sfx_click']);
    audio.unlock();
    await Promise.resolve();
    expect(audio.unlocked).toBe(true);
    audio.play('sfx_click');
    expect(f.calls.map((c) => c.key)).toEqual(['sfx_click']);
  });

  it('mute skips sounds, does not log them and stops what is playing', () => {
    const f = fakeScene();
    const audio = new AudioService();
    audio.load(f.scene);
    expect(audio.toggleMute()).toBe(true);
    expect(f.stopped()).toBe(1);
    audio.play('sfx_place');
    expect(f.calls).toEqual([]);
    expect(audio.played).toEqual([]);
    expect(audio.toggleMute()).toBe(false);
    audio.play('sfx_place');
    expect(f.calls.map((c) => c.key)).toEqual(['sfx_place']);
  });

  it('skips a file that failed to load', () => {
    const f = fakeScene('running', false);
    const audio = new AudioService();
    audio.load(f.scene);
    audio.play('sfx_lose');
    expect(f.calls).toEqual([]);
    expect(audio.played).toEqual(['sfx_lose']);
  });

  it('is silent and locked without a sound manager', () => {
    const audio = new AudioService();
    expect(audio.unlocked).toBe(false);
    audio.unlock();
    audio.play('sfx_pick');
    expect(audio.played).toEqual(['sfx_pick']);
  });
});
