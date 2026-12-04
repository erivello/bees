import { PerspectiveCamera, Scene, type Group } from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { t } from './i18n';
import {
  applyHiveTextureSets,
  createHiveTextureLoader,
  disposeHiveTextureSets,
  loadHiveTextureSets,
  type HiveTextureSets,
} from './hive-textures';
import { startLoop } from './loop';
import { applyQualityTier } from './quality';
import { getBrowserStorage, loadQualityTier, saveQualityTier } from './quality-store';
import { createRenderScheduler } from './render-scheduler';
import { backendLabel, createRenderer, type RendererBackend } from './renderer';
import { applyMetalEnvironment, createDaylightEnvironment } from '../features/environment/daylight';
import { hiveCentreMetres, hiveExternalSizeMetres } from '../domain/hive';
import {
  chooseQualityTier,
  qualitySettings,
  type QualityCapability,
  type QualityTier,
} from '../domain/quality';
import type { TextureResolution } from '../domain/texture-sets';
import { loadHive } from '../features/hive/hive';
import { createHiveInspection, type HiveInspection } from '../features/hive/inspection';
import { createSlidingTray, type SlidingTray } from '../features/hive/sliding-tray';
import type { DebugOverlay } from '../features/ui/debug-overlay';
import type { Overlay } from '../features/ui/overlay';

/** The scene handles the app exposes to the rest of the page. */
export interface AppHandle {
  readonly inspection: HiveInspection | null;
  readonly slidingTray: SlidingTray | null;
  /** The active quality tier, remembered between visits. */
  readonly qualityTier: QualityTier;
  /** Requests a frame after a change the loop cannot see, such as settings. */
  requestRender(): void;
  /** Switches quality without reloading and remembers the choice. */
  setQualityTier(tier: QualityTier): void;
}

interface NavigatorWithDeviceMemory extends Navigator {
  readonly deviceMemory?: number;
}

function reportBackend(canvas: HTMLCanvasElement, backend: RendererBackend): void {
  canvas.dataset.rendererBackend = backend;
  console.info(`[bees] Active renderer backend: ${backendLabel(backend)}`);
}

/** The device facts the automatic tier choice is based on, from the browser. */
function readCapability(backend: RendererBackend): QualityCapability {
  const navigatorWithMemory = navigator as NavigatorWithDeviceMemory;
  return {
    backend,
    deviceMemoryGb: navigatorWithMemory.deviceMemory,
    hardwareConcurrency: navigatorWithMemory.hardwareConcurrency,
  };
}

export async function createApp(
  canvas: HTMLCanvasElement,
  overlay: Overlay,
  debugOverlay: DebugOverlay | null = null,
): Promise<AppHandle> {
  const { renderer, backend } = await createRenderer(canvas);
  reportBackend(canvas, backend);

  // A remembered choice wins; otherwise pick from the device's capability.
  // The WebGL 2 fallback thus starts at Minimum on a first visit (R1.b).
  const storage = getBrowserStorage();
  let qualityTier = loadQualityTier(storage) ?? chooseQualityTier(readCapability(backend));

  const scene = new Scene();
  const { environment: metalEnvironment, sun } = createDaylightEnvironment(scene, renderer);
  applyQualityTier(renderer, sun, qualityTier);

  const size = hiveExternalSizeMetres();
  const centre = hiveCentreMetres();
  const largestSide = Math.max(size.length, size.width, size.height);
  const distance = largestSide * 2.6;

  const camera = new PerspectiveCamera(45, window.innerWidth / window.innerHeight, 0.05, 100);
  camera.position.set(centre.x + distance, centre.y + distance * 0.6, centre.z + distance);
  camera.lookAt(centre.x, centre.y, centre.z);

  const controls = new OrbitControls(camera, renderer.domElement);
  controls.target.set(centre.x, centre.y, centre.z);
  controls.enableDamping = true;
  controls.dampingFactor = 0.08;
  controls.minDistance = largestSide * 0.8;
  controls.maxDistance = largestSide * 8;
  controls.maxPolarAngle = Math.PI / 2 - 0.02;
  controls.update();

  // Render on demand: the scheduler decides whether a frame is needed. Input
  // and damping both surface as control changes, which invalidate a frame; any
  // GSAP animation keeps the scene moving until it ends.
  const scheduler = createRenderScheduler();
  let interacting = false;
  let damping = false;
  let wasAnimating = false;

  controls.addEventListener('start', () => {
    interacting = true;
  });
  controls.addEventListener('end', () => {
    interacting = false;
  });
  controls.addEventListener('change', () => {
    scheduler.invalidate();
  });

  let inspection: HiveInspection | null = null;
  let slidingTray: SlidingTray | null = null;
  let hiveRoot: Group | null = null;

  // PBR texture sets (ADR 0009): one shared KTX2 loader, the set for the active
  // tier, and a token so a slow load cannot overwrite a newer tier's textures.
  const textureLoader = createHiveTextureLoader(renderer);
  let textureResolution: TextureResolution = qualitySettings(qualityTier).textureResolution;
  let textureRequest = 0;
  let hiveTextures: HiveTextureSets | null = null;

  try {
    const hive = await loadHive();
    hiveRoot = hive.root;
    applyMetalEnvironment(hive.root, metalEnvironment);
    try {
      hiveTextures = await loadHiveTextureSets(textureLoader, textureResolution);
      applyHiveTextureSets(hive.root, hiveTextures);
    } catch (error) {
      console.error('[bees] Could not load the PBR textures.', error);
    }
    scene.add(hive.root);
    inspection = createHiveInspection(hive, camera, renderer.domElement);
    slidingTray = createSlidingTray(hive.root, camera, renderer.domElement);
    overlay.setStatus(t('scene.hint'));
  } catch (error) {
    console.error(error);
    overlay.setStatus(t('scene.error'));
  }

  // Warm up every pipeline before the first frame, hiding the shader compile
  // stutter that is most visible on the WebGL 2 fallback.
  try {
    await renderer.compileAsync(scene, camera);
  } catch (error) {
    console.error('[bees] Could not precompile the scene.', error);
  }

  const resize = () => {
    camera.aspect = window.innerWidth / window.innerHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(window.innerWidth, window.innerHeight);
    scheduler.invalidate();
  };
  window.addEventListener('resize', resize);

  startLoop(() => {
    const animating = (inspection?.isAnimating ?? false) || (slidingTray?.isAnimating ?? false);

    const render = scheduler.shouldRender({
      input: interacting,
      damping,
      // Draw one more frame after a tween ends, so its final pose reaches the
      // screen instead of being skipped on the tick that completes it.
      animating: animating || wasAnimating,
    });
    wasAnimating = animating;

    if (!render) {
      return;
    }

    // Advancing the controls only while drawing keeps their damping tail
    // running frame by frame, and stops the clock once it settles.
    damping = controls.update();
    renderer.render(scene, camera);
    debugOverlay?.frame(performance.now());
  });

  async function switchHiveTextures(resolution: TextureResolution): Promise<void> {
    const request = ++textureRequest;

    try {
      const next = await loadHiveTextureSets(textureLoader, resolution);

      // A newer request finished first: discard this now-stale set.
      if (request !== textureRequest) {
        disposeHiveTextureSets(next);
        return;
      }

      if (hiveRoot) {
        applyHiveTextureSets(hiveRoot, next);
      }
      if (hiveTextures) {
        disposeHiveTextureSets(hiveTextures);
      }
      hiveTextures = next;
      scheduler.invalidate();
    } catch (error) {
      console.error('[bees] Could not switch the PBR textures.', error);
    }
  }

  return {
    inspection,
    slidingTray,
    get qualityTier(): QualityTier {
      return qualityTier;
    },
    requestRender(): void {
      scheduler.invalidate();
    },
    setQualityTier(tier: QualityTier): void {
      const changed = tier !== qualityTier;
      qualityTier = tier;
      if (changed) {
        applyQualityTier(renderer, sun, tier);
      }
      saveQualityTier(storage, tier);

      // High and Medium share 1K, Low and Minimum share 512, so only a change
      // of resolution needs the texture sets loaded again.
      const nextResolution = qualitySettings(tier).textureResolution;
      if (changed && nextResolution !== textureResolution) {
        textureResolution = nextResolution;
        void switchHiveTextures(nextResolution);
      }

      // Settings changes have no ongoing state, so ask for one frame.
      scheduler.invalidate();
    },
  };
}
