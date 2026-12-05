import { describe, expect, it, beforeEach } from 'vitest';
import { t, setLang, getLang, detectLang, hasKey } from '../../src/services/I18n';
import uk from '../../src/locales/uk.json';
import en from '../../src/locales/en.json';

describe('I18n (GDD 14.7)', () => {
  beforeEach(() => setLang('uk'));

  it('detects the language from navigator.language', () => {
    expect(detectLang('uk-UA')).toBe('uk');
    expect(detectLang('uk')).toBe('uk');
    expect(detectLang('en-US')).toBe('en');
    expect(detectLang('de')).toBe('en');
    expect(detectLang(undefined)).toBe('en');
  });

  it('translates keys from uk.json', () => {
    expect(t('menu.endless')).toBe('Нескінченний режим');
    expect(t('boot.tapToStart')).toBe('Торкніться, щоб почати');
    expect(getLang()).toBe('uk');
  });

  it('interpolates {params}', () => {
    expect(t('fx.combo', { n: 2 })).toBe('Комбо ×2');
  });

  it('returns the key for a missing translation', () => {
    expect(t('no.such.key')).toBe('no.such.key');
    expect(hasKey('no.such.key')).toBe(false);
  });

  it('en.json has the same keys as uk.json', () => {
    expect(Object.keys(en).sort()).toEqual(Object.keys(uk).sort());
    setLang('en');
    expect(getLang()).toBe('en');
    expect(hasKey('menu.endless')).toBe(true);
  });
});
