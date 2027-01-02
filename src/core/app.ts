import { PerspectiveCamera, Scene, type Group, type Material } from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { t } from './i18n';
import {
  applyHiveTextureSets,
  applyTextureSetsToMaterials,
  createHiveTextureLoader,
  disposeHiveTextureSets,
  loadHiveTextureSets,
  type HiveTextureSets,
} from './hive-textures';
import { startLoop } from './loop';
import { applyQualityTier } from './quality';
import { getBrowserStorage, loadQualityTier, saveQualityTier } from './quality-store';
import { loadSkySettings, saveSkySettings } from './environment-store';
import { createRenderScheduler } from './render-scheduler';
import { createShadowUpdates, type ShadowUpdates } from './shadow-updates';
import { backendLabel, createRenderer, waitForGpu, type RendererBackend } from './renderer';
import { applyMetalEnvironment, createDaylightEnvironment } from '../features/environment/daylight';
import { BEE_TYPES } from '../domain/bee-body';
import { faceBees, SWARM_TYPES } from '../domain/bees';
import { colonyQueenCourt } from '../domain/queen';
import type { FrameKind } from '../domain/comb';
import { shadowCastersBoundsMetres } from '../domain/shadow';
import { createQualityEffects } from '../features/environment/quality-effects';
import { focusTarget } from '../domain/focus';
import { hiveCentreMetres, hiveExternalSizeMetres } from '../domain/hive';
import {
  chooseQualityTier,
  qualitySettings,
  qualityTierFromSearch,
  type QualityCapability,
  type QualityTier,
} from '../domain/quality';
import { DEFAULT_SKY_SETTINGS, type SkySettings } from '../domain/sky';
import type { TextureResolution } from '../domain/texture-sets';
import { loadHive } from '../features/hive/hive';
import { setFrameShadows } from '../features/hive/frame-shadows';
import { loadFrameRack } from '../features/frame/rack';
import { createHiveInspection, type HiveInspection } from '../features/hive/inspection';
import { createSlidingTray, type SlidingTray } from '../features/hive/sliding-tray';
import { createFrameInspection, type FrameInspection } from '../features/frame/frame-inspection';
import { COMB_OFFSCREEN_Y, createComb, type CombMesh } from '../features/comb/comb';
import { createBeeSwarm, loadBeeModels, type BeeModels } from '../features/bees/bees';
import type { Benchmark } from '../features/ui/benchmark';
import type { DebugOverlay } from '../features/ui/debug-overlay';
import type { Overlay } from '../features/ui/overlay';

/** The scene handles the app exposes to the rest of the page. */
export interface AppHandle {
  readonly inspection: HiveInspection | null;
  readonly slidingTray: SlidingTray | null;
  /** The active quality tier, remembered between visits. */
  readonly qualityTier: QualityTier;
  /** The active hour, month and weather, remembered between visits. */
  readonly skySettings: SkySettings;
  /** Requests a frame after a change the loop cannot see, such as settings. */
  requestRender(): void;
  /** Switches quality without reloading and remembers the choice. */
  setQualityTier(tier: QualityTier): void;
  /** Changes the sky and sun without reloading and remembers the choice. */
  setSkySettings(settings: SkySettings): void;
}

interface NavigatorWithDeviceMemory extends Navigator {
  readonly deviceMemory?: number;
}

/**
 * How many warm-up frames the loading phase draws, each in its own animation
 * frame. Frames drawn back to back in one task are not enough: three.js builds
 * the shadow and output-chain pipelines again on the first frame of a new
 * animation frame, and on Metal a shadow pipeline alone can take over 200 ms.
 * Three frames also cover the effect targets that alternate between frames,
 * so the first interactive frame creates no pipeline at all.
 */
const WARM_UP_FRAMES = 3;

/** Resolves on the browser's next animation frame. */
function nextAnimationFrame(): Promise<void> {
  return new Promise((resolve) => {
    requestAnimationFrame(() => resolve());
  });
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
    touchPoints: navigator.maxTouchPoints,
  };
}

export async function createApp(
  canvas: HTMLCanvasElement,
  overlay: Overlay,
  debugOverlay: DebugOverlay | null = null,
  benchmark: Benchmark | null = null,
): Promise<AppHandle> {
  const { renderer, backend } = await createRenderer(canvas);
  reportBackend(canvas, backend);

  // A forced tier wins over the remembered choice and is not saved, so a
  // measurement URL (?quality=…) leaves the visitor's setting alone. Then a
  // remembered choice, otherwise the device's capability. The WebGL 2 fallback
  // thus starts at Minimum on a first visit (R1.b).
  const storage = getBrowserStorage();
  let qualityTier =
    qualityTierFromSearch(window.location.search) ??
    loadQualityTier(storage) ??
    chooseQualityTier(readCapability(backend));
  let skySettings = loadSkySettings(storage) ?? DEFAULT_SKY_SETTINGS;

  const scene = new Scene();
  const shadowBounds = shadowCastersBoundsMetres();
  const daylight = createDaylightEnvironment(scene, renderer, skySettings, shadowBounds);
  const { environment: metalEnvironment, sun } = daylight;

  // Set once the warm-up is over: its draws must all run the shadow pass.
  let shadowUpdates: ShadowUpdates | null = null;

  const applyTier = (tier: QualityTier): void => {
    applyQualityTier(renderer, sun, tier);
    daylight.setShadowQuality(qualitySettings(tier).shadows);
    shadowUpdates?.invalidate();
  };
  applyTier(qualityTier);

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

  const effects = createQualityEffects(renderer, scene, camera);
  effects.setTier(qualityTier);

  // Render on demand: the scheduler decides whether a frame is needed. Input
  // and damping both surface as control changes, which invalidate a frame; any
  // GSAP animation keeps the scene moving until it ends. Temporal effects ask
  // for a bounded tail of settling frames, so the loop still comes to rest.
  const scheduler = createRenderScheduler();
  let interacting = false;
  let damping = false;
  let wasAnimating = false;

  const requestRender = (): void => {
    scheduler.invalidate(effects.settleFrames());
  };

  controls.addEventListener('start', () => {
    interacting = true;
  });
  controls.addEventListener('end', () => {
    interacting = false;
    requestRender();
  });
  controls.addEventListener('change', requestRender);

  // The first frame plus any settling frames the initial tier's temporal effect
  // needs. It stays bounded, so a still scene comes to rest.
  requestRender();

  let inspection: HiveInspection | null = null;
  let slidingTray: SlidingTray | null = null;
  let frameInspection: FrameInspection | null = null;
  let hiveRoot: Group | null = null;
  let rackRoot: Group | null = null;
  let beeModels: BeeModels | null = null;
  const beeMaterials = (): Material[] =>
    BEE_TYPES.flatMap((type) => beeModels?.parts[type].map((part) => part.material) ?? []);
  // A comb drawn during the warm-up, then kept hidden, so the first lift does not stall
  // on compiling the cell materials (SPEC §12.1, R16).
  let combWarmUp: CombMesh | null = null;

  // PBR texture sets (ADR 0009): one shared KTX2 loader, the set for the active
  // tier, and a token so a slow load cannot overwrite a newer tier's textures.
  const textureLoader = createHiveTextureLoader(renderer);
  let textureResolution: TextureResolution = qualitySettings(qualityTier).textureResolution;
  let textureRequest = 0;
  let hiveTextures: HiveTextureSets | null = null;

  let loaded = false;
  try {
    const [hive, rack, loadedBees] = await Promise.all([
      loadHive(),
      loadFrameRack(),
      loadBeeModels(),
    ]);
    hiveRoot = hive.root;
    rackRoot = rack;
    beeModels = loadedBees;
    applyMetalEnvironment(hive.root, metalEnvironment);
    setFrameShadows(hive.root, qualitySettings(qualityTier).frameShadows);
    try {
      hiveTextures = await loadHiveTextureSets(textureLoader, textureResolution);
      applyHiveTextureSets(hive.root, hiveTextures);
      applyHiveTextureSets(rack, hiveTextures);
      applyTextureSetsToMaterials(beeMaterials(), hiveTextures);
    } catch (error) {
      console.error('[bees] Could not load the PBR textures.', error);
    }
    scene.add(hive.root);
    scene.add(rack);
    const pickRoots = [hive.root, rack];
    const frameBusy = (): boolean =>
      frameInspection?.isHeld === true || frameInspection?.isAnimating === true;
    inspection = createHiveInspection(hive, camera, renderer.domElement, {
      canInteract: () => !frameBusy(),
      pickRoots,
      framesOut: () => frameInspection?.framesOut ?? new Set<FrameKind>(),
      onReturnBlocked: () => overlay.showMessage(t('hive.framesOut')),
    });
    slidingTray = createSlidingTray(hive.root, camera, renderer.domElement, {
      canInteract: () => !frameBusy(),
      pickRoots,
    });
    frameInspection = createFrameInspection({
      hive,
      rack,
      camera,
      controls,
      domElement: renderer.domElement,
      overlay,
      canLiftBrood: () =>
        (inspection?.canExtractFrames('brood') ?? false) && !(inspection?.isAnimating ?? false),
      canLiftSuper: () =>
        (inspection?.canExtractFrames('super') ?? false) && !(inspection?.isAnimating ?? false),
      // Putting a frame back uses the pure box state only, so it is not hidden
      // for the whole hold if a component happened to be animating at the end
      // of the lift.
      canPutBack: (kind) => inspection?.canExtractFrames(kind) ?? false,
      getQualityTier: () => qualityTier,
      beeModels: loadedBees,
      requestRender,
    });
    loaded = true;
  } catch (error) {
    console.error(error);
    overlay.setStatus(t('scene.error'));
  }

  // The comb does not exist until a frame is lifted, so without this its
  // materials would compile on that first lift and stall it. Draw a warm-up
  // comb far below the camera during the warm-up, out of the visible scene but
  // still submitted so its pipelines compile before the user interacts; it then
  // stays in the scene, hidden, to keep them cached.
  if (loaded && beeModels !== null) {
    combWarmUp = createComb(4, qualityTier);
    // Warm the deterministic route selection during loading as well as the
    // shader pipeline: the first real brood lift then takes the warm path.
    const faceSwarm = faceBees('brood', 4, 'front');
    const warmBees = SWARM_TYPES.map((type) => {
      const sample = faceSwarm.find((bee) => bee.type === type);
      if (!sample) throw new Error(`The warm-up brood face has no ${type}.`);
      return sample;
    });
    // The queen and her court have materials and a motion of their own to warm.
    // Built here once, the lift of her frame finds them ready.
    const court = colonyQueenCourt();
    faceBees('brood', court.frameNumber, court.face);
    // A sample of each kind of bee on each face compiles the bee materials with the comb,
    // so the first held frame does not stall on them (SPEC §12.1, R16).
    for (const face of ['front', 'back'] as const) {
      combWarmUp.attachToFace(face, createBeeSwarm(warmBees, beeModels, 'brood', face, court));
    }
    combWarmUp.group.position.y = COMB_OFFSCREEN_Y;
    combWarmUp.group.traverse((object) => {
      object.frustumCulled = false;
    });
    scene.add(combWarmUp.group);
  }

  // Precompile the scene materials asynchronously. `compileAsync` only covers
  // the scene passes, so this is not enough on its own.
  try {
    await effects.compileAsync();
  } catch (error) {
    console.error('[bees] Could not precompile the scene.', error);
  }

  // Then draw the warm-up frames while the loading message is still up, each
  // in its own animation frame like the real loop: the post-processing output
  // chain still builds its shaders on the first draw, and the shadow map and
  // the PBR textures are compiled or uploaded then too.
  // Wait for the GPU to finish that work as well, because on WebGPU a draw
  // returns while its pipelines and uploads are still pending in the GPU
  // process. Only then does the first interactive frame reuse warm resources
  // (SPEC 12.1, ADR 0007).
  try {
    for (let frame = 0; frame < WARM_UP_FRAMES; frame += 1) {
      await nextAnimationFrame();
      effects.render();
    }
    await waitForGpu(renderer, backend);
  } catch (error) {
    console.error('[bees] Could not warm up the scene.', error);
  }

  // Keep the warm-up comb in the scene, hidden: its render objects hold the
  // cell pipeline and shader program in three's cache. Disposing it would drop
  // their last reference and free them, so the first real lift would compile
  // the whole cell pipeline again — a ~200 ms stall on the reference phone.
  // Hiding it costs no draw call; the whole comb's resources are a few hundred
  // kilobytes. SPEC §12.1 (R16).
  if (combWarmUp) {
    combWarmUp.group.visible = false;
  }

  // From here on the shadow map is drawn again only when it would change (R16).
  shadowUpdates = createShadowUpdates(scene, sun);

  if (loaded) {
    overlay.setStatus(t('scene.hint'));
  }

  benchmark?.attach({
    renderer,
    backend,
    camera,
    controls,
    inspection,
    frameInspection,
    getTier: () => qualityTier,
  });

  const resize = () => {
    camera.aspect = window.innerWidth / window.innerHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(window.innerWidth, window.innerHeight);
    requestRender();
  };
  window.addEventListener('resize', resize);

  let lastBeeFrame: number | null = null;
  startLoop(() => {
    const now = performance.now();
    const benchmarkRunning = benchmark?.isRunning ?? false;
    const animating =
      (inspection?.isAnimating ?? false) ||
      (slidingTray?.isAnimating ?? false) ||
      (frameInspection?.isAnimating ?? false) ||
      benchmarkRunning;

    // Draw the tween's final pose and let a temporal effect settle after it.
    if (wasAnimating && !animating) {
      requestRender();
    }
    wasAnimating = animating;

    const liveBees = frameInspection?.beesInView() ?? false;
    const render = scheduler.shouldRender({ input: interacting, damping, animating, liveBees });
    if (!render) {
      lastBeeFrame = null;
      beeModels?.pause();
      return;
    }

    if (liveBees && beeModels !== null) {
      beeModels.advance(lastBeeFrame === null ? 0 : (now - lastBeeFrame) / 1000);
      lastBeeFrame = now;
    } else {
      lastBeeFrame = null;
      beeModels?.pause();
    }

    // Advancing the controls only while drawing keeps their damping tail
    // running frame by frame, and stops the clock once it settles. While a
    // frame is held the inspection drives the camera itself, so leave the
    // controls alone: their minDistance would clamp the close-up.
    damping = frameInspection?.isHeld === true ? false : controls.update();
    // The focus follows the frame in hand, or else the lifted component as it
    // moves, so read it each frame.
    effects.setFocusPoint(
      focusTarget(frameInspection?.focusPoint ?? null, inspection?.focusPoint ?? null),
    );
    // The benchmark drives the camera and the hive before the draw, then reads
    // the frame's draw calls and timing after it.
    benchmark?.beforeFrame(now);
    // Prepare the comb before the rise, then draw its camera-facing face (R16).
    frameInspection?.updateView();
    // Everything has its final pose for this frame: see if the shadows changed.
    shadowUpdates?.update();
    benchmark?.beforeDraw();
    effects.render();
    benchmark?.afterDraw();
    debugOverlay?.frame(now);
    benchmark?.afterFrame(now);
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
      if (rackRoot) {
        applyHiveTextureSets(rackRoot, next);
      }
      applyTextureSetsToMaterials(beeMaterials(), next);
      if (hiveTextures) {
        disposeHiveTextureSets(hiveTextures);
      }
      hiveTextures = next;
      requestRender();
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
    get skySettings(): SkySettings {
      return skySettings;
    },
    requestRender,
    setQualityTier(tier: QualityTier): void {
      const changed = tier !== qualityTier;
      qualityTier = tier;
      if (changed) {
        applyTier(tier);
        effects.setTier(tier);
        if (hiveRoot) {
          setFrameShadows(hiveRoot, qualitySettings(tier).frameShadows);
        }
      }
      saveQualityTier(storage, tier);

      // High and Medium share 1K, Low and Minimum share 512, so only a change
      // of resolution needs the texture sets loaded again.
      const nextResolution = qualitySettings(tier).textureResolution;
      if (changed && nextResolution !== textureResolution) {
        textureResolution = nextResolution;
        void switchHiveTextures(nextResolution);
      }

      // Settings changes have no ongoing state, so ask for a frame and let a
      // newly enabled temporal effect settle.
      requestRender();
    },
    setSkySettings(settings: SkySettings): void {
      const changed =
        settings.hour !== skySettings.hour ||
        settings.month !== skySettings.month ||
        settings.weather !== skySettings.weather;
      skySettings = settings;

      if (changed) {
        daylight.setSky(settings, shadowBounds);
      }
      saveSkySettings(storage, settings);

      // The sky has no ongoing state either, so one frame is enough.
      requestRender();
    },
  };
}
