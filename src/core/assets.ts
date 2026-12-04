import type { Group } from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { textureFile, type TextureMapType, type TextureResolution } from '../domain/texture-sets';

/** URL of a committed GLB, honouring Vite's base for the GitHub Pages sub-path. */
export function modelUrl(fileName: string): string {
  return `${import.meta.env.BASE_URL}models/${fileName}`;
}

/** URL of one baked PBR texture map for a tier resolution. */
export function textureUrl(
  resolution: TextureResolution,
  setName: string,
  map: TextureMapType,
): string {
  return `${import.meta.env.BASE_URL}models/${textureFile(resolution, setName, map)}`;
}

export async function loadModel(fileName: string): Promise<Group> {
  const loader = new GLTFLoader();
  const gltf = await loader.loadAsync(modelUrl(fileName));
  return gltf.scene;
}
