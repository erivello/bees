import { PerspectiveCamera, Scene } from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { t } from './i18n';
import { startLoop } from './loop';
import { backendLabel, createRenderer, type RendererBackend } from './renderer';
import { applyMetalEnvironment, createDaylightEnvironment } from '../features/environment/daylight';
import { hiveCentreMetres, hiveExternalSizeMetres } from '../domain/hive';
import { loadHive } from '../features/hive/hive';
import { createHiveInspection, type HiveInspection } from '../features/hive/inspection';
import { createSlidingTray, type SlidingTray } from '../features/hive/sliding-tray';
import type { Overlay } from '../features/ui/overlay';

/** The scene animations, exposed so render-on-demand can query them. */
export interface AppAnimations {
  readonly inspection: HiveInspection | null;
  readonly slidingTray: SlidingTray | null;
}

function reportBackend(canvas: HTMLCanvasElement, backend: RendererBackend): void {
  canvas.dataset.rendererBackend = backend;
  console.info(`[bees] Active renderer backend: ${backendLabel(backend)}`);
}

export async function createApp(
  canvas: HTMLCanvasElement,
  overlay: Overlay,
): Promise<AppAnimations> {
  const { renderer, backend } = await createRenderer(canvas);
  reportBackend(canvas, backend);

  const scene = new Scene();
  const environment = createDaylightEnvironment(scene, renderer);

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

  let inspection: HiveInspection | null = null;
  let slidingTray: SlidingTray | null = null;

  try {
    const hive = await loadHive();
    applyMetalEnvironment(hive.root, environment);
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
  };
  window.addEventListener('resize', resize);

  startLoop(() => {
    controls.update();
    renderer.render(scene, camera);
  });

  return { inspection, slidingTray };
}
