import type { Group } from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

/** URL of a committed GLB, honouring Vite's base for the GitHub Pages sub-path. */
export function modelUrl(fileName: string): string {
  return `${import.meta.env.BASE_URL}models/${fileName}`;
}

export async function loadModel(fileName: string): Promise<Group> {
  const loader = new GLTFLoader();
  const gltf = await loader.loadAsync(modelUrl(fileName));
  return gltf.scene;
}
