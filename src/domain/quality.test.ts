import { describe, expect, it } from 'vitest';
import {
  chooseQualityTier,
  hasPostProcessing,
  isQualityTier,
  parseQualityTier,
  qualitySettings,
  qualityTierFromSearch,
  QUALITY_SETTINGS,
  QUALITY_TIERS,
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

  it('gives High soft shadows, GTAO, temporal antialiasing, depth of field and bloom (R4.c)', () => {
    expect(qualitySettings('high')).toMatchObject({
      shadows: 'soft',
      antialiasing: 'temporal',
      ambientOcclusion: true,
      depthOfField: true,
      bloom: true,
      renderScale: 1,
    });
    expect(hasPostProcessing(qualitySettings('high'))).toBe(true);
  });

  it('gives Medium soft shadows and spatial antialiasing only (R4.c)', () => {
    expect(qualitySettings('medium')).toMatchObject({
      shadows: 'soft',
      antialiasing: 'fxaa',
      ambientOcclusion: false,
      depthOfField: false,
      bloom: false,
      renderScale: 1,
    });
    expect(hasPostProcessing(qualitySettings('medium'))).toBe(true);
  });

  it('gives Low simple shadows, no post-processing and 512 textures (R4.c)', () => {
    expect(qualitySettings('low')).toMatchObject({
      shadows: 'simple',
      antialiasing: 'none',
      ambientOcclusion: false,
      depthOfField: false,
      bloom: false,
      textureResolution: 512,
      renderScale: 1,
    });
    expect(hasPostProcessing(qualitySettings('low'))).toBe(false);
  });

  it('gives Minimum no shadows and a reduced resolution (R4.c)', () => {
    expect(qualitySettings('minimum')).toMatchObject({
      shadows: 'none',
      antialiasing: 'none',
      ambientOcclusion: false,
      depthOfField: false,
      bloom: false,
      textureResolution: 512,
      combContentDetail: 'minimal',
      frameShadows: false,
    });
    expect(qualitySettings('minimum').renderScale).toBeLessThan(1);
    expect(hasPostProcessing(qualitySettings('minimum'))).toBe(false);
  });

  it('coarsens the comb contents and drops the frame shadows on the lower tiers (R6)', () => {
    expect(qualitySettings('high').combContentDetail).toBe('full');
    expect(qualitySettings('medium').combContentDetail).toBe('full');
    expect(qualitySettings('low').combContentDetail).toBe('reduced');
    expect(qualitySettings('minimum').combContentDetail).toBe('minimal');

    expect(qualitySettings('high').frameShadows).toBe(true);
    expect(qualitySettings('medium').frameShadows).toBe(true);
    expect(qualitySettings('low').frameShadows).toBe(false);
    expect(qualitySettings('minimum').frameShadows).toBe(false);
  });
});

describe('shadow map size', () => {
  it('gives High the largest shadow map and never shrinks it down the tiers', () => {
    const sizes = QUALITY_TIERS.map((tier) => qualitySettings(tier).shadowMapSize);
    expect(sizes[0]).toBe(2048);
    expect([...sizes].sort((a, b) => b - a)).toEqual(sizes);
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

describe('a tier forced in the URL', () => {
  it('reads ?quality= and ignores an absent or invalid value', () => {
    expect(qualityTierFromSearch('?quality=minimum')).toBe('minimum');
    expect(qualityTierFromSearch('?renderer=webgl&quality=low&bench=1')).toBe('low');
    expect(qualityTierFromSearch('')).toBeNull();
    expect(qualityTierFromSearch('?quality=ultra')).toBeNull();
    expect(qualityTierFromSearch('?quality=HIGH')).toBeNull();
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

  it('caps a phone or tablet at Medium even when it reports eight strong cores', () => {
    // The reference phone class: mid-range GPU, but Android browsers often
    // report 8 cores and 8 GB, which must not select High.
    expect(
      chooseQualityTier({
        backend: 'webgpu',
        deviceMemoryGb: 8,
        hardwareConcurrency: 8,
        touchPoints: 5,
      }),
    ).toBe('medium');
    expect(
      chooseQualityTier({
        backend: 'webgpu',
        deviceMemoryGb: 16,
        hardwareConcurrency: 16,
        touchPoints: 1,
      }),
    ).toBe('medium');
    expect(chooseQualityTier({ backend: 'webgpu', touchPoints: 1 })).toBe('medium');
  });

  it('drops a weak touch device to Low', () => {
    expect(
      chooseQualityTier({
        backend: 'webgpu',
        deviceMemoryGb: 8,
        hardwareConcurrency: 2,
        touchPoints: 5,
      }),
    ).toBe('low');
    expect(
      chooseQualityTier({
        backend: 'webgpu',
        deviceMemoryGb: 2,
        hardwareConcurrency: 8,
        touchPoints: 5,
      }),
    ).toBe('low');
  });

  it('still starts the WebGL 2 fallback at Minimum on a touch device', () => {
    expect(
      chooseQualityTier({
        backend: 'webgl',
        deviceMemoryGb: 8,
        hardwareConcurrency: 8,
        touchPoints: 5,
      }),
    ).toBe('minimum');
  });
});
