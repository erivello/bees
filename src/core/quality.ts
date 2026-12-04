import {
  BasicShadowMap,
  PCFShadowMap,
  type DirectionalLight,
  type WebGPURenderer,
} from 'three/webgpu';
import { qualitySettings, type QualityTier } from '../domain/quality';

/** The device pixel ratio is capped here, before the tier's render scale. */
const MAX_PIXEL_RATIO = 2;

/** The PCF filter's softness: WebGPU removed PCFSoftShadowMap, so radius does the job. */
const SOFT_SHADOW_RADIUS = 3;
const SIMPLE_SHADOW_RADIUS = 1;

/**
 * Applies a tier to the live renderer and scene: shadows and render resolution.
 * Post-processing lives in the quality-effects module. The sun's own
 * `castShadow` is coordinated by the daylight environment, which also knows
 * whether the sun is above the horizon. This is the Three.js glue around the
 * pure tier table; the caller requests a redraw afterwards because the app
 * renders on demand.
 */
export function applyQualityTier(
  renderer: WebGPURenderer,
  sun: DirectionalLight,
  tier: QualityTier,
): void {
  const settings = qualitySettings(tier);
  const castShadows = settings.shadows !== 'none';

  renderer.shadowMap.enabled = castShadows;
  renderer.shadowMap.type = settings.shadows === 'soft' ? PCFShadowMap : BasicShadowMap;
  sun.shadow.radius = settings.shadows === 'soft' ? SOFT_SHADOW_RADIUS : SIMPLE_SHADOW_RADIUS;
  // The shadow node resizes its map to mapSize on the next shadow pass.
  sun.shadow.mapSize.set(settings.shadowMapSize, settings.shadowMapSize);

  const renderScale = settings.renderScale;
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, MAX_PIXEL_RATIO) * renderScale);
  renderer.setSize(window.innerWidth, window.innerHeight);
}
