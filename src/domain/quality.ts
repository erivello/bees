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

/** How a tier smoothes the edges: no post-processing, FXAA or temporal reprojection. */
export type AntialiasingQuality = 'none' | 'fxaa' | 'temporal';

/** How much geometry the contents inside the comb cells get (SPEC §12.1, R6). */
export type CombDetailLevel = 'full' | 'reduced' | 'minimal';

/** Everything a visual feature needs to know for a given tier. */
export interface QualitySettings {
  /** Shadow map quality: soft, simple or none. */
  readonly shadows: ShadowQuality;
  /** Shadow map side in pixels, over the area fitted to the hive. */
  readonly shadowMapSize: 1024 | 2048;
  /** Antialiasing technique applied after the scene pass. */
  readonly antialiasing: AntialiasingQuality;
  /** Whether screen-space ground-truth ambient occlusion runs. */
  readonly ambientOcclusion: boolean;
  /** Whether depth of field runs on the frame in hand or the last removed component (SPEC §12.1). */
  readonly depthOfField: boolean;
  /** Whether a subtle bloom runs. */
  readonly bloom: boolean;
  /** Detail of the cell contents; the cell walls and floors stay 3D at every tier (R6). */
  readonly combContentDetail: CombDetailLevel;
  /** Whether the wooden frames left in the hive cast shadows (R6). */
  readonly frameShadows: boolean;
  /** Texture set resolution in pixels, once baked textures arrive. */
  readonly textureResolution: 512 | 1024;
  /** Multiplier on the device pixel ratio. Below 1 renders at reduced resolution. */
  readonly renderScale: number;
}

/**
 * Per-tier settings from the PRD (R4.c): High gets soft shadows, GTAO, temporal
 * antialiasing, depth of field and bloom; Medium gets soft shadows and spatial
 * antialiasing (FXAA); Low and Minimum keep simple or no shadows and no
 * post-processing. Only High is temporal, so only it asks the loop for extra
 * settling frames. High also gets the larger shadow map; the others share
 * 1024, which over the area fitted to the hive is still a few millimetres a
 * pixel.
 */
export const QUALITY_SETTINGS: Record<QualityTier, QualitySettings> = {
  high: {
    shadows: 'soft',
    shadowMapSize: 2048,
    antialiasing: 'temporal',
    ambientOcclusion: true,
    depthOfField: true,
    bloom: true,
    combContentDetail: 'full',
    frameShadows: true,
    textureResolution: 1024,
    renderScale: 1,
  },
  medium: {
    shadows: 'soft',
    shadowMapSize: 1024,
    antialiasing: 'fxaa',
    ambientOcclusion: false,
    depthOfField: false,
    bloom: false,
    combContentDetail: 'full',
    frameShadows: true,
    textureResolution: 1024,
    renderScale: 1,
  },
  low: {
    shadows: 'simple',
    shadowMapSize: 1024,
    antialiasing: 'none',
    ambientOcclusion: false,
    depthOfField: false,
    bloom: false,
    combContentDetail: 'reduced',
    frameShadows: false,
    textureResolution: 512,
    renderScale: 1,
  },
  minimum: {
    shadows: 'none',
    shadowMapSize: 1024,
    antialiasing: 'none',
    ambientOcclusion: false,
    depthOfField: false,
    bloom: false,
    combContentDetail: 'minimal',
    frameShadows: false,
    textureResolution: 512,
    renderScale: 0.75,
  },
};

/** The settings a tier applies, from the single tier table. */
export function qualitySettings(tier: QualityTier): QualitySettings {
  return QUALITY_SETTINGS[tier];
}

/** Whether a tier's settings draw any post-processing pass at all. */
export function hasPostProcessing(settings: QualitySettings): boolean {
  return (
    settings.antialiasing !== 'none' ||
    settings.ambientOcclusion ||
    settings.depthOfField ||
    settings.bloom
  );
}

/** Whether a value is one of the known tiers. */
export function isQualityTier(value: unknown): value is QualityTier {
  return typeof value === 'string' && (QUALITY_TIERS as readonly string[]).includes(value);
}

/** Parses a value read from storage, returning `null` when it is absent or invalid. */
export function parseQualityTier(value: unknown): QualityTier | null {
  return isQualityTier(value) ? value : null;
}

/**
 * Parses a tier forced with `?quality=` in the URL, used to pin the tier while
 * measuring. It takes precedence over the remembered choice and is never saved,
 * so a benchmark URL does not change the visitor's settings.
 */
export function qualityTierFromSearch(search: string): QualityTier | null {
  return parseQualityTier(new URLSearchParams(search).get('quality'));
}

/** The device facts the automatic choice is based on. */
export interface QualityCapability {
  readonly backend: QualityBackend;
  /** Approximate device memory in gigabytes (`navigator.deviceMemory`), when exposed. */
  readonly deviceMemoryGb?: number;
  /** Logical CPU cores (`navigator.hardwareConcurrency`), when exposed. */
  readonly hardwareConcurrency?: number;
  /** Touch points (`navigator.maxTouchPoints`): above zero marks a phone or tablet. */
  readonly touchPoints?: number;
}

const HIGH_CORES = 8;
const HIGH_MEMORY_GB = 8;
const MEDIUM_CORES = 4;
const MEDIUM_MEMORY_GB = 4;

/** A phone or tablet never starts above Medium, whatever its core count says. */
const TOUCH_MAX_TIER: QualityTier = 'medium';

function hasModestCapability(capability: QualityCapability): boolean {
  const tooFewCores =
    capability.hardwareConcurrency !== undefined && capability.hardwareConcurrency < MEDIUM_CORES;
  const tooLittleMemory =
    capability.deviceMemoryGb !== undefined && capability.deviceMemoryGb < MEDIUM_MEMORY_GB;
  return tooFewCores || tooLittleMemory;
}

/**
 * Picks a tier automatically from the device's capability (R4.a). The WebGL 2
 * fallback always starts at Minimum (R1.b); WebGPU devices are split by core
 * count and memory, treating a missing value optimistically.
 *
 * Phones and tablets are capped at Medium. Mid-range Android phones often
 * report eight cores and 8 GB, which would otherwise choose High, but High's
 * GTAO, temporal antialiasing, depth of field and bloom are too heavy to hold
 * 30 FPS on the reference phone (a mid-range Adreno-class GPU with WebGPU on).
 * Weak touch devices drop to Low. These thresholds are a technical starting
 * point to tune by measurement (ADR 0010).
 */
export function chooseQualityTier(capability: QualityCapability): QualityTier {
  if (capability.backend === 'webgl') {
    return 'minimum';
  }

  const { deviceMemoryGb, hardwareConcurrency, touchPoints } = capability;

  if ((touchPoints ?? 0) > 0) {
    return hasModestCapability(capability) ? 'low' : TOUCH_MAX_TIER;
  }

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
