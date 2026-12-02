import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { broodBoxExternalSizeMetres, dimensions } from '../src/domain/dimensions';
import { BROOD_BOX_NODES } from '../src/domain/model-contract';

const GLB_MAGIC = 0x46546c67;
const GLB_JSON_CHUNK = 0x4e4f534a;

interface GltfNode {
  name?: string;
  mesh?: number;
  children?: number[];
}

interface GltfMesh {
  primitives: { attributes: { POSITION?: number } }[];
}

interface GltfAccessor {
  min?: number[];
  max?: number[];
  type?: string;
}

interface GltfJson {
  nodes?: GltfNode[];
  meshes?: GltfMesh[];
  accessors?: GltfAccessor[];
}

const EXPECTED_BROOD_BOX_NODES = Object.values(BROOD_BOX_NODES);

function readGlbJson(filePath: string): GltfJson {
  const buffer = readFileSync(filePath);
  expect(buffer.readUInt32LE(0)).toBe(GLB_MAGIC);
  expect(buffer.readUInt32LE(16)).toBe(GLB_JSON_CHUNK);

  const jsonLength = buffer.readUInt32LE(12);
  const jsonText = buffer.toString('utf8', 20, 20 + jsonLength);
  return JSON.parse(jsonText) as GltfJson;
}

function positionAccessors(json: GltfJson): GltfAccessor[] {
  const accessors = json.accessors ?? [];

  return (json.meshes ?? [])
    .flatMap((mesh) => mesh.primitives)
    .map((primitive) => primitive.attributes.POSITION)
    .filter((index): index is number => typeof index === 'number')
    .map((index) => accessors[index])
    .filter((accessor): accessor is GltfAccessor => accessor !== undefined);
}

describe('public/models/brood-box.glb', () => {
  const glb = readGlbJson(resolve(process.cwd(), 'public/models/brood-box.glb'));

  it('contains the documented node names the code looks up', () => {
    const nodeNames = (glb.nodes ?? []).map((node) => node.name);

    for (const expectedName of EXPECTED_BROOD_BOX_NODES) {
      expect(nodeNames).toContain(expectedName);
    }
  });

  it('is expressed in metres with Y up, matching dimensions.json', () => {
    const accessors = positionAccessors(glb);
    expect(accessors.length).toBeGreaterThan(0);

    let minX = Infinity;
    let minY = Infinity;
    let minZ = Infinity;
    let maxX = -Infinity;
    let maxY = -Infinity;
    let maxZ = -Infinity;

    for (const accessor of accessors) {
      if (!accessor.min || !accessor.max) {
        continue;
      }
      minX = Math.min(minX, accessor.min[0] ?? Infinity);
      minY = Math.min(minY, accessor.min[1] ?? Infinity);
      minZ = Math.min(minZ, accessor.min[2] ?? Infinity);
      maxX = Math.max(maxX, accessor.max[0] ?? -Infinity);
      maxY = Math.max(maxY, accessor.max[1] ?? -Infinity);
      maxZ = Math.max(maxZ, accessor.max[2] ?? -Infinity);
    }

    const size = broodBoxExternalSizeMetres(dimensions.broodBox);

    expect(maxX - minX).toBeCloseTo(size.length, 3);
    expect(maxY - minY).toBeCloseTo(size.height, 3);
    expect(maxZ - minZ).toBeCloseTo(size.width, 3);
    expect(minY).toBeCloseTo(0, 3);
    expect(maxX).toBeLessThan(2);
  });
});
