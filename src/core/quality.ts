import {
  BasicShadowMap,
  PCFShadowMap,
  type DirectionalLight,
  type WebGPURenderer,
} from 'three/webgpu';
import { qualitySettings, type QualityTier } from '../domain/quality';

/** The device pixel ratio is capped here, before the tier's render scale. */
const MAX_PIXEL_RATIO = 2;

/**
 * Applies a tier to the live renderer and scene: shadows, post-processing and
 * render resolution. This is the Three.js glue around the pure tier table; the
 * caller requests a redraw afterwards because the app renders on demand.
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
  sun.castShadow = castShadows;

  const renderScale = settings.renderScale;
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, MAX_PIXEL_RATIO) * renderScale);
  renderer.setSize(window.innerWidth, window.innerHeight);
}
