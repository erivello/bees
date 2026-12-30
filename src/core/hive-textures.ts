import {
  Mesh,
  MeshStandardMaterial,
  NoColorSpace,
  RepeatWrapping,
  SRGBColorSpace,
  type Material,
  type Object3D,
  type Texture,
} from 'three';
import { MeshStandardNodeMaterial, type WebGPURenderer } from 'three/webgpu';
import { KTX2Loader } from 'three/addons/loaders/KTX2Loader.js';
import {
  HIVE_TEXTURE_SETS,
  type TextureMapType,
  type TextureResolution,
} from '../domain/texture-sets';
import { textureUrl } from './assets';

/** The maps loaded for one material. Missing maps are simply absent. */
export type HiveTextureMap = Partial<Record<TextureMapType, Texture>>;

/** Loaded textures keyed by the GLB material name they belong to. */
export type HiveTextureSets = Map<string, HiveTextureMap>;

/**
 * Creates the KTX2 loader shared by every texture request. The Basis
 * transcoder files are served from `public/basis/` so they follow the
 * `/bees/` base path in development and in the production build, and
 * `detectSupport` picks the right target format on WebGPU and WebGL 2.
 */
export function createHiveTextureLoader(renderer: WebGPURenderer): KTX2Loader {
  const loader = new KTX2Loader();
  loader.setTranscoderPath(`${import.meta.env.BASE_URL}basis/`);
  loader.detectSupport(renderer);
  return loader;
}

function configureTexture(texture: Texture, map: TextureMapType): void {
  texture.wrapS = RepeatWrapping;
  texture.wrapT = RepeatWrapping;
  texture.colorSpace = map === 'basecolor' ? SRGBColorSpace : NoColorSpace;
  texture.channel = 0;
  texture.needsUpdate = true;
}

/** Loads every map of every set at the resolution the active tier asks for. */
export async function loadHiveTextureSets(
  loader: KTX2Loader,
  resolution: TextureResolution,
): Promise<HiveTextureSets> {
  const sets: HiveTextureSets = new Map();
  const pending: Promise<void>[] = [];

  for (const set of HIVE_TEXTURE_SETS) {
    const maps: HiveTextureMap = {};

    for (const map of set.maps) {
      pending.push(
        loader.loadAsync(textureUrl(resolution, set.name, map)).then((texture) => {
          configureTexture(texture, map);
          maps[map] = texture;
        }),
      );
    }

    for (const material of set.materials) {
      sets.set(material, maps);
    }
  }

  await Promise.all(pending);
  return sets;
}

/** Layers the baked maps onto every material of a loaded GLB. */
export function applyHiveTextureSets(root: Object3D, sets: HiveTextureSets): void {
  const materials = new Set<Material>();
  root.traverse((object) => {
    if (object instanceof Mesh) {
      for (const material of [object.material].flat() as Material[]) {
        materials.add(material);
      }
    }
  });
  applyTextureSetsToMaterials(materials, sets);
}

/**
 * Layers the baked maps onto materials, matched by name. The base colour factor
 * and opacity are cleared so the baked colour and alpha are not reduced, and
 * roughness/metalness factors become 1 because the maps now carry those values.
 */
export function applyTextureSetsToMaterials(
  materials: Iterable<Material>,
  sets: HiveTextureSets,
): void {
  for (const material of materials) {
    if (!(
      material instanceof MeshStandardMaterial || material instanceof MeshStandardNodeMaterial
    )) {
      continue;
    }

    const maps = sets.get(material.name);
    if (!maps) {
      continue;
    }

    material.map = maps.basecolor ?? null;
    material.normalMap = maps.normal ?? null;
    material.roughnessMap = maps.roughness ?? null;
    material.aoMap = maps.ao ?? null;
    material.metalnessMap = maps.metalness ?? null;

    if (material.map) {
      material.color.setRGB(1, 1, 1);
      material.opacity = 1;
      // Sheer materials wait hidden for the alpha that cuts their outline.
      material.visible = true;
    }
    if (material.roughnessMap) {
      material.roughness = 1;
    }
    if (material.metalnessMap) {
      material.metalness = 1;
    }
    material.aoMapIntensity = 1;
    material.needsUpdate = true;
  }
}

/** Releases the GPU textures of a set that is no longer in use. */
export function disposeHiveTextureSets(sets: HiveTextureSets): void {
  const disposed = new Set<Texture>();

  for (const maps of sets.values()) {
    for (const texture of Object.values(maps)) {
      if (texture && !disposed.has(texture)) {
        disposed.add(texture);
        texture.dispose();
      }
    }
  }
}
