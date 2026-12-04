/**
 * The baked PBR texture sets (SPEC §9, ADR 0009). The manifest shared with the
 * Blender script lists which map files each material needs; this module turns
 * it into the typed file scheme the loader uses. Pure and free of Three.js.
 */
import manifest from '../../shared/textures.json';

/** The maps a baked set can contain, in the order the file names use. */
export const TEXTURE_MAP_TYPES = ['basecolor', 'normal', 'roughness', 'ao', 'metalness'] as const;

export type TextureMapType = (typeof TEXTURE_MAP_TYPES)[number];

/** The resolutions the model pipeline bakes: 1K for High, 512 for the rest. */
export const TEXTURE_RESOLUTIONS = [1024, 512] as const;

export type TextureResolution = (typeof TEXTURE_RESOLUTIONS)[number];

/** One baked set and the GLB materials it is layered onto. */
export interface HiveTextureSet {
  readonly name: string;
  readonly materials: readonly string[];
  readonly maps: readonly TextureMapType[];
}

function isTextureMapType(value: string): value is TextureMapType {
  return (TEXTURE_MAP_TYPES as readonly string[]).includes(value);
}

const manifestResolutions = manifest.resolutions.join(',');
if (manifestResolutions !== TEXTURE_RESOLUTIONS.join(',')) {
  throw new Error(
    `shared/textures.json resolutions ${manifestResolutions} do not match ${TEXTURE_RESOLUTIONS.join(',')}.`,
  );
}

/** Whether a value is one of the baked resolutions. */
export function isTextureResolution(value: number): value is TextureResolution {
  return (TEXTURE_RESOLUTIONS as readonly number[]).includes(value);
}

/** The texture sets from the shared manifest, validated against the known maps. */
export const HIVE_TEXTURE_SETS: readonly HiveTextureSet[] = manifest.sets.map((set) => {
  const maps = set.maps.filter(isTextureMapType);
  if (maps.length !== set.maps.length) {
    throw new Error(`Texture set "${set.name}" names an unknown map type.`);
  }
  return { name: set.name, materials: set.materials, maps };
});

/** Path of one map's KTX2 file, relative to the models folder. */
export function textureFile(
  resolution: TextureResolution,
  setName: string,
  map: TextureMapType,
): string {
  return `textures/${resolution}/${setName}-${map}.ktx2`;
}
