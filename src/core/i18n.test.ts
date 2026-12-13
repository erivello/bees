import { describe, expect, it } from 'vitest';
import { CELL_CONTENTS } from '../domain/comb';
import { cellInfoKeys } from '../domain/cell-info';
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
    for (const phase of [
      'phaseOpen',
      'phaseExtract',
      'phaseTurn',
      'phaseRack',
      'phasePutBack',
      'phaseClose',
    ]) {
      expect(t(`benchmark.${phase}`), phase).not.toBe('');
    }
    expect(t('benchmark.budget30')).not.toBe('');
    expect(t('frame.putBack')).not.toBe('');
    expect(t('frame.turn')).toBe('Gira');
    expect(t('frame.boxBrood')).toBe('Nido');
    expect(t('frame.boxSuper')).toBe('Melario');
    expect(t('frame.held')).not.toBe('');
    expect(t('hive.framesOut')).not.toBe('');
  });

  it('names and explains every cell content (R15.b)', () => {
    for (const content of CELL_CONTENTS) {
      const keys = cellInfoKeys(content);
      expect(t(keys.name), `${content} name`).not.toBe('');
      expect(t(keys.explanation), `${content} explanation`).not.toBe('');
    }
    expect(t(cellInfoKeys('matureLarva').name)).toBe('Larva di operaia');
    expect(t(cellInfoKeys('cappedBrood').name)).toBe('Covata opercolata');
    expect(t(cellInfoKeys('honey').name)).toBe('Miele opercolato');
    // The three pollen colours share one card.
    expect(cellInfoKeys('pollenAmber')).toEqual(cellInfoKeys('pollenRust'));
  });

  it('fails loudly when a translation key is missing', () => {
    expect(() => t('scene.missing')).toThrow('scene.missing');
  });
});
