import { describe, expect, it } from 'vitest';
import {
  chooseQualityTier,
  isQualityTier,
  parseQualityTier,
  QUALITY_SETTINGS,
  QUALITY_TIERS,
  qualitySettings,
} from './quality';

describe('quality tier table', () => {
  it('defines all four tiers in descending order', () => {
    expect(QUALITY_TIERS).toEqual(['high', 'medium', 'low', 'minimum']);
  });

  it('reads the per-tier settings from one table', () => {
    for (const tier of QUALITY_TIERS) {
      expect(qualitySettings(tier)).toBe(QUALITY_SETTINGS[tier]);
    }
  });

  it('gives Low simple shadows, no post-processing and 512 textures (R4.c)', () => {
    expect(qualitySettings('low')).toMatchObject({
      shadows: 'simple',
      postProcessing: false,
      textureResolution: 512,
      renderScale: 1,
    });
  });

  it('gives Minimum no shadows and a reduced resolution (R4.c)', () => {
    expect(qualitySettings('minimum')).toMatchObject({
      shadows: 'none',
      postProcessing: false,
      textureResolution: 512,
    });
    expect(qualitySettings('minimum').renderScale).toBeLessThan(1);
  });

  it('keeps Medium and High on Low effects until their effects arrive', () => {
    for (const tier of ['high', 'medium'] as const) {
      expect(qualitySettings(tier)).toMatchObject({
        shadows: 'simple',
        postProcessing: false,
        renderScale: 1,
      });
    }
  });
});

describe('parsing a remembered tier', () => {
  it('accepts the known tiers', () => {
    expect(parseQualityTier('high')).toBe('high');
    expect(parseQualityTier('medium')).toBe('medium');
    expect(parseQualityTier('low')).toBe('low');
    expect(parseQualityTier('minimum')).toBe('minimum');
  });

  it('rejects absent, unknown and non-string values', () => {
    expect(parseQualityTier(null)).toBeNull();
    expect(parseQualityTier(undefined)).toBeNull();
    expect(parseQualityTier('')).toBeNull();
    expect(parseQualityTier('ultra')).toBeNull();
    expect(parseQualityTier('HIGH')).toBeNull();
    expect(parseQualityTier(1)).toBeNull();
    expect(isQualityTier('high')).toBe(true);
    expect(isQualityTier('ultra')).toBe(false);
  });
});

describe('automatic tier choice', () => {
  it('starts the WebGL 2 fallback at Minimum (R4.a, R1.b)', () => {
    expect(
      chooseQualityTier({ backend: 'webgl', deviceMemoryGb: 16, hardwareConcurrency: 16 }),
    ).toBe('minimum');
  });

  it('picks High on a strong WebGPU device', () => {
    expect(
      chooseQualityTier({ backend: 'webgpu', deviceMemoryGb: 16, hardwareConcurrency: 12 }),
    ).toBe('high');
    expect(chooseQualityTier({ backend: 'webgpu', hardwareConcurrency: 8 })).toBe('high');
  });

  it('picks Medium on a mid-range WebGPU device', () => {
    expect(
      chooseQualityTier({ backend: 'webgpu', deviceMemoryGb: 4, hardwareConcurrency: 4 }),
    ).toBe('medium');
    expect(chooseQualityTier({ backend: 'webgpu' })).toBe('medium');
  });

  it('picks Low on a weak WebGPU device', () => {
    expect(
      chooseQualityTier({ backend: 'webgpu', deviceMemoryGb: 2, hardwareConcurrency: 8 }),
    ).toBe('low');
    expect(
      chooseQualityTier({ backend: 'webgpu', deviceMemoryGb: 8, hardwareConcurrency: 2 }),
    ).toBe('low');
  });
});
