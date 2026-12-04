import { describe, expect, it } from 'vitest';
import { t } from './i18n';

describe('i18n', () => {
  it('reads user-visible strings from the Italian translation file', () => {
    expect(t('app.title')).toBe('Bees — Simulatore di apicoltura');
    expect(t('scene.loading')).not.toBe('');
    expect(t('scene.hint')).not.toBe('');
    expect(t('scene.error')).not.toBe('');
    expect(t('settings.title')).not.toBe('');
    expect(t('settings.quality')).not.toBe('');
    expect(t('settings.qualityHigh')).toBe('Alta');
    expect(t('settings.qualityMinimum')).toBe('Minima');
  });

  it('fails loudly when a translation key is missing', () => {
    expect(() => t('scene.missing')).toThrow('scene.missing');
  });
});
