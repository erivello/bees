import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  broodBoxExternalSizeMetres,
  dimensions,
  millimetresToMetres,
  type Size3,
} from '../src/domain/dimensions';
import {
  BOTTOM_BOARD_MODEL_FILE,
  BOTTOM_BOARD_NODES,
  BROOD_BOX_MODEL_FILE,
  BROOD_BOX_NODES,
  BROOD_FRAME_MODEL_FILE,
  BROOD_FRAME_NODES,
  ENTRANCE_REDUCER_MODEL_FILE,
  ENTRANCE_REDUCER_NODES,
  LANDING_BOARD_MODEL_FILE,
  LANDING_BOARD_NODES,
  TRAY_MODEL_FILE,
  TRAY_NODES,
} from '../src/domain/model-contract';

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

interface Bounds {
  min: [number, number, number];
  max: [number, number, number];
}

interface ModelSpec {
  fileName: string;
  nodes: readonly string[];
  size: Size3;
}

const mm = millimetresToMetres;

function readGlbJson(fileName: string): GltfJson {
  const filePath = resolve(process.cwd(), 'public/models', fileName);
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

function boundsOfAccessors(accessors: GltfAccessor[]): Bounds {
  const min: [number, number, number] = [Infinity, Infinity, Infinity];
  const max: [number, number, number] = [-Infinity, -Infinity, -Infinity];

  for (const accessor of accessors) {
    if (!accessor.min || !accessor.max) {
      continue;
    }

    for (let axis = 0; axis < 3; axis += 1) {
      min[axis] = Math.min(min[axis] ?? Infinity, accessor.min[axis] ?? Infinity);
      max[axis] = Math.max(max[axis] ?? -Infinity, accessor.max[axis] ?? -Infinity);
    }
  }

  return { min, max };
}

function boundsOf(json: GltfJson): Bounds {
  return boundsOfAccessors(positionAccessors(json));
}

function nodeBounds(json: GltfJson, nodeName: string): Bounds {
  const node = (json.nodes ?? []).find((candidate) => candidate.name === nodeName);
  if (!node || node.mesh === undefined) {
    throw new Error(`GLB has no mesh node "${nodeName}".`);
  }

  const mesh = (json.meshes ?? [])[node.mesh];
  if (!mesh) {
    throw new Error(`GLB node "${nodeName}" has no mesh.`);
  }

  const accessors = json.accessors ?? [];
  const positions = mesh.primitives
    .map((primitive) => primitive.attributes.POSITION)
    .filter((index): index is number => typeof index === 'number')
    .map((index) => accessors[index])
    .filter((accessor): accessor is GltfAccessor => accessor !== undefined);

  return boundsOfAccessors(positions);
}

function modelSpecs(): ModelSpec[] {
  const { broodBox, broodFrame, bottomBoard, landingBoard, entranceReducer } = dimensions;

  return [
    {
      fileName: BROOD_BOX_MODEL_FILE,
      nodes: Object.values(BROOD_BOX_NODES),
      size: broodBoxExternalSizeMetres(broodBox),
    },
    {
      fileName: BROOD_FRAME_MODEL_FILE,
      nodes: Object.values(BROOD_FRAME_NODES),
      size: {
        length: mm(broodBox.topBarLength),
        width: mm(
          Math.max(broodFrame.topBarDepth, broodFrame.sideBarDepth, broodFrame.bottomBarDepth),
        ),
        height: mm(broodBox.frameHeight),
      },
    },
    {
      fileName: BOTTOM_BOARD_MODEL_FILE,
      nodes: Object.values(BOTTOM_BOARD_NODES),
      size: {
        length: mm(bottomBoard.length),
        width: mm(bottomBoard.width),
        height: mm(bottomBoard.height),
      },
    },
    {
      fileName: TRAY_MODEL_FILE,
      nodes: Object.values(TRAY_NODES),
      size: {
        length: mm(bottomBoard.trayLength),
        width: mm(bottomBoard.trayWidth),
        height: mm(bottomBoard.trayHeight),
      },
    },
    {
      fileName: LANDING_BOARD_MODEL_FILE,
      nodes: Object.values(LANDING_BOARD_NODES),
      size: {
        length: mm(landingBoard.length),
        width: mm(landingBoard.depth),
        height: mm(landingBoard.thickness),
      },
    },
    {
      fileName: ENTRANCE_REDUCER_MODEL_FILE,
      nodes: Object.values(ENTRANCE_REDUCER_NODES),
      size: {
        length: mm(entranceReducer.width),
        width: mm(entranceReducer.thickness),
        height: mm(entranceReducer.height),
      },
    },
  ];
}

describe.each(modelSpecs())('public/models/$fileName', ({ fileName, nodes, size }) => {
  const glb = readGlbJson(fileName);

  it('contains the documented node names the code looks up', () => {
    const nodeNames = (glb.nodes ?? []).map((node) => node.name);

    for (const expectedName of nodes) {
      expect(nodeNames).toContain(expectedName);
    }
  });

  it('is expressed in metres with Y up, matching dimensions.json', () => {
    const bounds = boundsOf(glb);
    expect(bounds.max[0]).toBeGreaterThan(bounds.min[0]);
    expect(bounds.max[1]).toBeGreaterThan(bounds.min[1]);
    expect(bounds.max[2]).toBeGreaterThan(bounds.min[2]);

    expect(bounds.max[0] - bounds.min[0]).toBeCloseTo(size.length, 3);
    expect(bounds.max[1] - bounds.min[1]).toBeCloseTo(size.height, 3);
    expect(bounds.max[2] - bounds.min[2]).toBeCloseTo(size.width, 3);
    expect(bounds.min[1]).toBeCloseTo(0, 3);
    expect(bounds.max[0]).toBeLessThan(2);
  });
});

describe('bottom board vertical layout', () => {
  it('keeps the screen at or below the entrance floor and the tray under the screen', () => {
    const bottomBoard = readGlbJson(BOTTOM_BOARD_MODEL_FILE);
    const tray = readGlbJson(TRAY_MODEL_FILE);
    const screen = nodeBounds(bottomBoard, BOTTOM_BOARD_NODES.screen);
    const trayBounds = nodeBounds(tray, TRAY_NODES.base);
    const entranceFloor = mm(dimensions.bottomBoard.height - dimensions.entranceReducer.height);

    expect(screen.max[1]).toBeLessThanOrEqual(entranceFloor + 1e-6);
    expect(trayBounds.max[1]).toBeLessThanOrEqual(screen.min[1] + 1e-6);
  });
});
