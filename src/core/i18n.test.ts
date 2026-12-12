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
    expect(t('benchmark.title')).toBe('Benchmark');
    expect(t('benchmark.phaseOrbit')).not.toBe('');
    expect(t('benchmark.budget30')).not.toBe('');
    expect(t('frame.putBack')).not.toBe('');
    expect(t('frame.turn')).toBe('Gira');
    expect(t('frame.boxBrood')).toBe('Nido');
    expect(t('frame.boxSuper')).toBe('Melario');
    expect(t('frame.held')).not.toBe('');
    expect(t('hive.framesOut')).not.toBe('');
  });

  it('fails loudly when a translation key is missing', () => {
    expect(() => t('scene.missing')).toThrow('scene.missing');
  });
});
