import uk from '../locales/uk.json';
import en from '../locales/en.json';

export type Lang = 'uk' | 'en';

const DICTS: Record<Lang, Record<string, string>> = { uk, en };

let current: Lang = 'uk';

/** GDD §14.7: Ukrainian when navigator.language is uk, otherwise English. */
export function detectLang(navigatorLanguage: string | undefined): Lang {
  return navigatorLanguage?.toLowerCase().startsWith('uk') ? 'uk' : 'en';
}

export function setLang(lang: Lang): void {
  current = lang;
}

export function getLang(): Lang {
  return current;
}

export function hasKey(key: string): boolean {
  return key in DICTS[current];
}

/** Translates a key; `{name}` placeholders are replaced from params. Missing keys return the key. */
export function t(key: string, params?: Record<string, string | number>): string {
  const raw = DICTS[current][key] ?? key;
  if (!params) return raw;
  return raw.replace(/\{(\w+)\}/g, (m, name: string) =>
    name in params ? String(params[name]) : m,
  );
}
