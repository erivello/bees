/**
 * Quality tiers (SPEC §12.1, ADR 0010). This module is the single source of
 * truth every visual feature reads: the tier table, the automatic choice from
 * the device's capability, and the parsing of a value remembered in the
 * browser. It stays pure and free of Three.js and DOM so it can be unit tested.
 */

/** Tiers from the highest to the lowest quality. */
export const QUALITY_TIERS = ['high', 'medium', 'low', 'minimum'] as const;

export type QualityTier = (typeof QUALITY_TIERS)[number];

/** The rendering backend the renderer ended up using. */
export type QualityBackend = 'webgpu' | 'webgl';

/** What a tier asks of the shadows. */
export type ShadowQuality = 'soft' | 'simple' | 'none';

/** Everything a visual feature needs to know for a given tier. */
export interface QualitySettings {
  /** Shadow map quality: soft, simple or none. */
  readonly shadows: ShadowQuality;
  /** Whether post-processing (GTAO, antialiasing, depth of field, bloom) runs. */
  readonly postProcessing: boolean;
  /** Texture set resolution in pixels, once baked textures arrive. */
  readonly textureResolution: 512 | 1024;
  /** Multiplier on the device pixel ratio. Below 1 renders at reduced resolution. */
  readonly renderScale: number;
}

/**
 * Per-tier settings from the PRD (R4.c). Medium and High reuse Low's current
 * effects (simple shadows, no post-processing) until their soft shadows,
 * antialiasing, GTAO, depth of field and bloom arrive; their texture sets are
 * already declared for when the baked textures ship.
 */
export const QUALITY_SETTINGS: Record<QualityTier, QualitySettings> = {
  high: {
    shadows: 'simple',
    postProcessing: false,
    textureResolution: 1024,
    renderScale: 1,
  },
  medium: {
    shadows: 'simple',
    postProcessing: false,
    textureResolution: 1024,
    renderScale: 1,
  },
  low: {
    shadows: 'simple',
    postProcessing: false,
    textureResolution: 512,
    renderScale: 1,
  },
  minimum: {
    shadows: 'none',
    postProcessing: false,
    textureResolution: 512,
    renderScale: 0.75,
  },
};

/** The settings a tier applies, from the single tier table. */
export function qualitySettings(tier: QualityTier): QualitySettings {
  return QUALITY_SETTINGS[tier];
}

/** Whether a value is one of the known tiers. */
export function isQualityTier(value: unknown): value is QualityTier {
  return typeof value === 'string' && (QUALITY_TIERS as readonly string[]).includes(value);
}

/** Parses a value read from storage, returning `null` when it is absent or invalid. */
export function parseQualityTier(value: unknown): QualityTier | null {
  return isQualityTier(value) ? value : null;
}

/** The device facts the automatic choice is based on. */
export interface QualityCapability {
  readonly backend: QualityBackend;
  /** Approximate device memory in gigabytes (`navigator.deviceMemory`), when exposed. */
  readonly deviceMemoryGb?: number;
  /** Logical CPU cores (`navigator.hardwareConcurrency`), when exposed. */
  readonly hardwareConcurrency?: number;
}

const HIGH_CORES = 8;
const HIGH_MEMORY_GB = 8;
const MEDIUM_CORES = 4;
const MEDIUM_MEMORY_GB = 4;

/**
 * Picks a tier automatically from the device's capability (R4.a). The WebGL 2
 * fallback always starts at Minimum (R1.b); WebGPU devices are split by core
 * count and memory, treating a missing value optimistically. These thresholds
 * are a technical starting point to tune by measurement (ADR 0010).
 */
export function chooseQualityTier(capability: QualityCapability): QualityTier {
  if (capability.backend === 'webgl') {
    return 'minimum';
  }

  const { deviceMemoryGb, hardwareConcurrency } = capability;

  const enoughCoresForHigh = hardwareConcurrency !== undefined && hardwareConcurrency >= HIGH_CORES;
  const enoughMemoryForHigh = deviceMemoryGb === undefined || deviceMemoryGb >= HIGH_MEMORY_GB;
  if (enoughCoresForHigh && enoughMemoryForHigh) {
    return 'high';
  }

  const enoughCoresForMedium =
    hardwareConcurrency === undefined || hardwareConcurrency >= MEDIUM_CORES;
  const enoughMemoryForMedium = deviceMemoryGb === undefined || deviceMemoryGb >= MEDIUM_MEMORY_GB;
  if (enoughCoresForMedium && enoughMemoryForMedium) {
    return 'medium';
  }

  return 'low';
}
