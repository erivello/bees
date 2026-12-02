import { PerspectiveCamera, Scene, Vector3 } from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { t } from './i18n';
import { startLoop } from './loop';
import { createRenderer } from './renderer';
import { createDaylightEnvironment } from '../features/environment/daylight';
import { broodBoxPlacement, loadBroodBox } from '../features/hive/brood-box';
import type { Overlay } from '../features/ui/overlay';

export async function createApp(canvas: HTMLCanvasElement, overlay: Overlay): Promise<void> {
  const renderer = createRenderer(canvas);
  const scene = new Scene();
  createDaylightEnvironment(scene);

  const placement = broodBoxPlacement();
  const largestSide = Math.max(placement.size.length, placement.size.width, placement.size.height);
  const distance = largestSide * 2.6;

  const camera = new PerspectiveCamera(45, window.innerWidth / window.innerHeight, 0.05, 100);
  camera.position.set(distance, placement.centerY + distance * 0.6, distance);
  camera.lookAt(new Vector3(0, placement.centerY, 0));

  const controls = new OrbitControls(camera, renderer.domElement);
  controls.target.set(0, placement.centerY, 0);
  controls.enableDamping = true;
  controls.dampingFactor = 0.08;
  controls.minDistance = largestSide * 0.8;
  controls.maxDistance = largestSide * 8;
  controls.maxPolarAngle = Math.PI / 2 - 0.02;
  controls.update();

  try {
    const broodBox = await loadBroodBox();
    scene.add(broodBox);
    overlay.setStatus(t('scene.hint'));
  } catch (error) {
    console.error(error);
    overlay.setStatus(t('scene.error'));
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
}
