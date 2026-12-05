import { AudioService } from './AudioService';
import { detectLang, setLang } from './I18n';
import { SaveService } from './SaveService';

/** Process-wide services shared by all scenes. */
export interface AppContext {
  save: SaveService;
  audio: AudioService;
  /** Fixed generator seed from `?seed=<n>`, or null for a random seed per game. */
  seed: number | null;
  /** `?test=1` enables window.__BP__. */
  testMode: boolean;
  version: string;
  /** Top-10 place of the most recent finished run in this session (highlighted on S-13). */
  lastPlace: number | null;
}

export function parseSeed(value: string | null): number | null {
  if (value === null || value.trim() === '') return null;
  const n = Number(value);
  return Number.isInteger(n) ? n >>> 0 : null;
}

export function createContext(search: string): AppContext {
  const params = new URLSearchParams(search);
  const save = new SaveService(SaveService.browserStorage(), detectLang(navigator.language));
  setLang(save.data.settings.lang);
  return {
    save,
    audio: new AudioService(save.data.settings.sfx),
    seed: parseSeed(params.get('seed')),
    testMode: params.get('test') === '1',
    version: __APP_VERSION__,
    lastPlace: null,
  };
}

let current: AppContext | null = null;

export function setContext(c: AppContext): void {
  current = c;
}

export function ctx(): AppContext {
  if (!current) throw new Error('AppContext is not initialised');
  return current;
}
