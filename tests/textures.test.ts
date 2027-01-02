import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  HIVE_TEXTURE_SETS,
  TEXTURE_MAP_TYPES,
  TEXTURE_RESOLUTIONS,
  textureFile,
  type TextureMapType,
  type TextureResolution,
} from '../src/domain/texture-sets';

const IDENTIFIER = Buffer.from([
  0xab, 0x4b, 0x54, 0x58, 0x20, 0x32, 0x30, 0xbb, 0x0d, 0x0a, 0x1a, 0x0a,
]);
const VK_FORMAT_UNDEFINED = 0;
const BASISLZ_SUPERCOMPRESSION = 1;
const TRANSFER_LINEAR = 1;
const TRANSFER_SRGB = 2;
const MAX_TOTAL_TEXTURE_BYTES = 4 * 1024 * 1024;

interface Ktx2Header {
  vkFormat: number;
  width: number;
  height: number;
  levelCount: number;
  supercompressionScheme: number;
  transferFunction: number;
}

function texturePath(resolution: TextureResolution, setName: string, map: TextureMapType): string {
  return resolve(process.cwd(), 'public/models', textureFile(resolution, setName, map));
}

function parseKtx2(bytes: Buffer): Ktx2Header {
  expect(bytes.subarray(0, IDENTIFIER.length).equals(IDENTIFIER)).toBe(true);

  const dfdOffset = bytes.readUInt32LE(48);

  return {
    vkFormat: bytes.readUInt32LE(12),
    width: bytes.readUInt32LE(20),
    height: bytes.readUInt32LE(24),
    levelCount: bytes.readUInt32LE(40),
    supercompressionScheme: bytes.readUInt32LE(44),
    transferFunction: bytes[dfdOffset + 14] ?? -1,
  };
}

function expectedFiles(): string[] {
  return HIVE_TEXTURE_SETS.flatMap((set) =>
    set.maps.map((map) => `${set.name}-${map}.ktx2`),
  ).sort();
}

function committedFiles(resolution: TextureResolution): string[] {
  const directory = resolve(process.cwd(), 'public/models/textures', String(resolution));
  return readdirSync(directory)
    .filter((file) => file.endsWith('.ktx2'))
    .sort();
}

describe('baked PBR texture sets', () => {
  it('declares base colour, normal, roughness and occlusion for every material', () => {
    const materials = HIVE_TEXTURE_SETS.flatMap((set) => set.materials);

    expect(materials).toEqual([
      'HiveWood',
      'HiveWaxPropolis',
      'HiveMetal',
      'HivePaint',
      'BeeBody',
      'BeeWing',
      'DroneBody',
      'DroneWing',
      'QueenBody',
      'QueenWing',
    ]);
    expect(TEXTURE_MAP_TYPES).toEqual(['basecolor', 'normal', 'roughness', 'ao', 'metalness']);
    expect(TEXTURE_RESOLUTIONS).toEqual([1024, 512]);

    for (const set of HIVE_TEXTURE_SETS) {
      expect(set.maps).toContain('basecolor');
      expect(set.maps).toContain('normal');
      expect(set.maps).toContain('roughness');
      expect(set.maps).toContain('ao');

      if (set.materials.includes('HiveMetal')) {
        expect(set.maps).toContain('metalness');
      } else {
        expect(set.maps).not.toContain('metalness');
      }
    }
  });

  it.each(TEXTURE_RESOLUTIONS)('ships exactly the declared %i maps as KTX2', (resolution) => {
    expect(committedFiles(resolution)).toEqual(expectedFiles());
  });

  it.each(TEXTURE_RESOLUTIONS)('bakes %i-resolution Basis Universal textures', (resolution) => {
    const expectedLevels = Math.log2(resolution) + 1;

    for (const set of HIVE_TEXTURE_SETS) {
      for (const map of set.maps) {
        const header = parseKtx2(readFileSync(texturePath(resolution, set.name, map)));

        expect(header.vkFormat).toBe(VK_FORMAT_UNDEFINED);
        expect(header.supercompressionScheme).toBe(BASISLZ_SUPERCOMPRESSION);
        expect(header.width).toBe(resolution);
        expect(header.height).toBe(resolution);
        expect(header.levelCount).toBe(expectedLevels);
        expect(header.transferFunction).toBe(map === 'basecolor' ? TRANSFER_SRGB : TRANSFER_LINEAR);
      }
    }
  });

  it('ships the KTX2 transcoder the loader fetches at runtime', () => {
    for (const file of ['basis_transcoder.js', 'basis_transcoder.wasm']) {
      const path = resolve(process.cwd(), 'public/basis', file);
      expect(existsSync(path)).toBe(true);
      expect(readFileSync(path).byteLength).toBeGreaterThan(0);
    }
  });

  it('keeps the transcoder in step with the installed Three.js', () => {
    // A Three.js upgrade can change the transcoder KTX2Loader expects: copy the
    // new files from node_modules/three/examples/jsm/libs/basis/ when this fails.
    for (const file of ['basis_transcoder.js', 'basis_transcoder.wasm']) {
      const shipped = readFileSync(resolve(process.cwd(), 'public/basis', file));
      const upstream = readFileSync(
        resolve(process.cwd(), 'node_modules/three/examples/jsm/libs/basis', file),
      );
      expect(shipped.equals(upstream)).toBe(true);
    }
  });

  it('keeps the whole texture set within the GPU memory budget', () => {
    const total = TEXTURE_RESOLUTIONS.reduce(
      (sum, resolution) =>
        sum +
        HIVE_TEXTURE_SETS.reduce(
          (setSum, set) =>
            setSum +
            set.maps.reduce(
              (mapSum, map) =>
                mapSum + readFileSync(texturePath(resolution, set.name, map)).byteLength,
              0,
            ),
          0,
        ),
      0,
    );

    expect(total).toBeGreaterThan(0);
    expect(total).toBeLessThanOrEqual(MAX_TOTAL_TEXTURE_BYTES);
  });
});
