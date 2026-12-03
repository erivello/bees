import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  boxExternalSizeMetres,
  broodBoxExternalSizeMetres,
  dimensions,
  millimetresToMetres,
  rebateShelfInBox,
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
  INNER_COVER_MODEL_FILE,
  INNER_COVER_NODES,
  LANDING_BOARD_MODEL_FILE,
  LANDING_BOARD_NODES,
  QUEEN_EXCLUDER_MODEL_FILE,
  QUEEN_EXCLUDER_NODES,
  ROOF_MODEL_FILE,
  ROOF_NODES,
  SUPER_BOX_MODEL_FILE,
  SUPER_BOX_NODES,
  SUPER_FRAME_MODEL_FILE,
  SUPER_FRAME_NODES,
  TRAY_MODEL_FILE,
  TRAY_NODES,
} from '../src/domain/model-contract';

const GLB_MAGIC = 0x46546c67;
const GLB_JSON_CHUNK = 0x4e4f534a;
const GLB_BIN_CHUNK = 0x004e4942;
const GLTF_FLOAT = 5126;

interface GltfNode {
  name?: string;
  mesh?: number;
  children?: number[];
}

interface GltfMesh {
  primitives: { attributes: { POSITION?: number } }[];
}

interface GltfBufferView {
  byteOffset?: number;
  byteLength: number;
  byteStride?: number;
}

interface GltfAccessor {
  bufferView?: number;
  byteOffset?: number;
  componentType?: number;
  count?: number;
  min?: number[];
  max?: number[];
  type?: string;
}

interface GltfJson {
  nodes?: GltfNode[];
  meshes?: GltfMesh[];
  accessors?: GltfAccessor[];
  bufferViews?: GltfBufferView[];
}

interface Glb {
  json: GltfJson;
  bin: Buffer;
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

function readGlb(fileName: string): Glb {
  const filePath = resolve(process.cwd(), 'public/models', fileName);
  const buffer = readFileSync(filePath);
  expect(buffer.readUInt32LE(0)).toBe(GLB_MAGIC);

  let offset = 12;
  let json: GltfJson | null = null;
  let bin = Buffer.alloc(0);

  while (offset + 8 <= buffer.length) {
    const chunkLength = buffer.readUInt32LE(offset);
    const chunkType = buffer.readUInt32LE(offset + 4);
    const dataStart = offset + 8;
    const data = buffer.subarray(dataStart, dataStart + chunkLength);

    if (chunkType === GLB_JSON_CHUNK) {
      json = JSON.parse(data.toString('utf8')) as GltfJson;
    } else if (chunkType === GLB_BIN_CHUNK) {
      bin = data;
    }

    offset = dataStart + chunkLength;
  }

  if (!json) {
    throw new Error(`GLB "${fileName}" has no JSON chunk.`);
  }

  return { json, bin };
}

function readGlbJson(fileName: string): GltfJson {
  return readGlb(fileName).json;
}

/** Raw vertex positions of a named mesh node, in metres. */
function nodePositions(glb: Glb, nodeName: string): [number, number, number][] {
  const node = (glb.json.nodes ?? []).find((candidate) => candidate.name === nodeName);
  if (!node || node.mesh === undefined) {
    throw new Error(`GLB has no mesh node "${nodeName}".`);
  }

  const mesh = (glb.json.meshes ?? [])[node.mesh];
  if (!mesh) {
    throw new Error(`GLB node "${nodeName}" has no mesh.`);
  }

  const accessors = glb.json.accessors ?? [];
  const bufferViews = glb.json.bufferViews ?? [];
  const positions: [number, number, number][] = [];

  for (const primitive of mesh.primitives) {
    const accessorIndex = primitive.attributes.POSITION;
    if (typeof accessorIndex !== 'number') {
      continue;
    }
    const accessor = accessors[accessorIndex];
    if (
      !accessor ||
      accessor.bufferView === undefined ||
      accessor.componentType !== GLTF_FLOAT ||
      accessor.type !== 'VEC3'
    ) {
      continue;
    }
    const view = bufferViews[accessor.bufferView];
    if (!view) {
      continue;
    }

    const base = (view.byteOffset ?? 0) + (accessor.byteOffset ?? 0);
    const stride = view.byteStride ?? 12;
    for (let index = 0; index < (accessor.count ?? 0); index += 1) {
      const start = base + index * stride;
      positions.push([
        glb.bin.readFloatLE(start),
        glb.bin.readFloatLE(start + 4),
        glb.bin.readFloatLE(start + 8),
      ]);
    }
  }

  return positions;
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
  const {
    broodBox,
    broodFrame,
    bottomBoard,
    landingBoard,
    entranceReducer,
    queenExcluder,
    superBox,
    superFrame,
    innerCover,
    roof,
  } = dimensions;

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
        length: mm(
          Math.max(broodFrame.topBarDepth, broodFrame.sideBarDepth, broodFrame.bottomBarDepth),
        ),
        width: mm(broodBox.topBarLength),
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
    {
      fileName: QUEEN_EXCLUDER_MODEL_FILE,
      nodes: Object.values(QUEEN_EXCLUDER_NODES),
      size: {
        length: mm(queenExcluder.length),
        width: mm(queenExcluder.width),
        height: mm(queenExcluder.thickness),
      },
    },
    {
      fileName: SUPER_BOX_MODEL_FILE,
      nodes: Object.values(SUPER_BOX_NODES),
      size: boxExternalSizeMetres(superBox),
    },
    {
      fileName: SUPER_FRAME_MODEL_FILE,
      nodes: Object.values(SUPER_FRAME_NODES),
      size: {
        length: mm(
          Math.max(superFrame.topBarDepth, superFrame.sideBarDepth, superFrame.bottomBarDepth),
        ),
        width: mm(superBox.topBarLength),
        height: mm(superBox.frameHeight),
      },
    },
    {
      fileName: INNER_COVER_MODEL_FILE,
      nodes: Object.values(INNER_COVER_NODES),
      size: {
        length: mm(innerCover.length),
        width: mm(innerCover.width),
        height: mm(innerCover.thickness),
      },
    },
    {
      fileName: ROOF_MODEL_FILE,
      nodes: Object.values(ROOF_NODES),
      size: {
        length: mm(roof.length),
        width: mm(roof.width),
        height: mm(roof.height),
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

function uniqueSorted(values: number[]): number[] {
  return Array.from(new Set(values.map((value) => value.toFixed(6))))
    .map(Number)
    .sort((a, b) => a - b);
}

function toothCentres(glb: Glb, nodeName: string): number[] {
  const edges = uniqueSorted(nodePositions(glb, nodeName).map(([x]) => x));
  const centres: number[] = [];

  for (let index = 0; index + 1 < edges.length; index += 2) {
    const left = edges[index] ?? 0;
    const right = edges[index + 1] ?? 0;
    centres.push((left + right) / 2);
  }

  return centres;
}

const boxSpecs = [
  {
    file: BROOD_BOX_MODEL_FILE,
    nodes: BROOD_BOX_NODES,
    box: dimensions.broodBox,
    frame: dimensions.broodFrame,
    frameFile: BROOD_FRAME_MODEL_FILE,
    frameNodes: BROOD_FRAME_NODES,
  },
  {
    file: SUPER_BOX_MODEL_FILE,
    nodes: SUPER_BOX_NODES,
    box: dimensions.superBox,
    frame: dimensions.superFrame,
    frameFile: SUPER_FRAME_MODEL_FILE,
    frameNodes: SUPER_FRAME_NODES,
  },
];

describe('cold-way frames and rebates', () => {
  it('makes the frame top bar span the box interior plus the rebates', () => {
    const frame = readGlbJson(BROOD_FRAME_MODEL_FILE);
    const topBar = nodeBounds(frame, BROOD_FRAME_NODES.topBar);

    expect(topBar.max[0] - topBar.min[0]).toBeCloseTo(mm(dimensions.broodFrame.topBarDepth), 4);
    expect(topBar.max[2] - topBar.min[2]).toBeCloseTo(mm(dimensions.broodBox.topBarLength), 4);
  });

  it('thins the top-bar ends into lugs above the top-bar body', () => {
    for (const { frameFile, frameNodes, box, frame } of boxSpecs) {
      const glb = readGlb(frameFile);
      const heights = uniqueSorted(nodePositions(glb, frameNodes.topBar).map(([, y]) => y));
      const frameTop = mm(box.frameHeight);
      const expected = [
        frameTop,
        frameTop - mm(frame.lugThickness),
        frameTop - mm(frame.topBarThickness),
      ];

      for (const height of expected) {
        expect(heights.some((candidate) => Math.abs(candidate - height) < 1e-6)).toBe(true);
      }
    }
  });

  it('keeps the bottom board plus landing board footprint as deep as the table', () => {
    const board = boundsOf(readGlbJson(BOTTOM_BOARD_MODEL_FILE));
    const landing = boundsOf(readGlbJson(LANDING_BOARD_MODEL_FILE));
    const boardDepth = board.max[2] - board.min[2];
    const landingDepth = landing.max[2] - landing.min[2];
    const expectedDepth = dimensions.bottomBoard.width + dimensions.landingBoard.depth;

    expect(board.max[0] - board.min[0]).toBeCloseTo(mm(dimensions.bottomBoard.length), 4);
    expect(boardDepth + landingDepth).toBeCloseTo(mm(expectedDepth), 4);
  });

  it('gives each box the right number of castellation teeth and spacing', () => {
    for (const { file, nodes, box } of boxSpecs) {
      const glb = readGlb(file);

      for (const nodeName of [nodes.castellationsFront, nodes.castellationsBack]) {
        const centres = toothCentres(glb, nodeName);
        expect(centres).toHaveLength(box.frameCount + 1);

        const halfInternalWidth = mm(box.internalWidth) / 2;
        expect(Math.max(...centres.map((centre) => Math.abs(centre)))).toBeLessThanOrEqual(
          halfInternalWidth,
        );

        for (let index = 1; index < centres.length - 2; index += 1) {
          const previous = centres[index] ?? 0;
          const current = centres[index + 1] ?? 0;
          expect(current - previous).toBeCloseTo(mm(box.frameSpacing), 4);
        }
      }
    }
  });

  it('puts the rebate shelf at the lug height in every wall', () => {
    for (const { file, nodes, box, frame } of boxSpecs) {
      const glb = readGlb(file);
      const shelf = mm(rebateShelfInBox(box, frame, dimensions.frameRest));

      for (const nodeName of [nodes.wallFront, nodes.wallBack, nodes.wallLeft, nodes.wallRight]) {
        const heights = nodePositions(glb, nodeName).map(([, y]) => y);
        expect(heights.some((height) => Math.abs(height - shelf) < 1e-6)).toBe(true);
      }
    }
  });

  it('closes the top corners: the side walls reach into the rebate zone', () => {
    for (const { file, nodes, box } of boxSpecs) {
      const glb = readGlb(file);
      const wallTop = mm(box.wallHeight);
      const positions = [nodes.wallLeft, nodes.wallRight].flatMap((nodeName) =>
        nodePositions(glb, nodeName).filter(([, y]) => y >= wallTop - 1e-6),
      );
      const depths = positions.map(([, , z]) => z);
      const depth = Math.max(...depths) - Math.min(...depths);
      const expected = box.internalDepth + 2 * dimensions.frameRest.rebateDepth;

      expect(depth).toBeCloseTo(mm(expected), 4);
    }
  });
});

describe('top of the hive', () => {
  it('overhangs the roof beyond the inner cover on every side', () => {
    const roof = boundsOf(readGlbJson(ROOF_MODEL_FILE));
    const cover = boundsOf(readGlbJson(INNER_COVER_MODEL_FILE));

    expect(roof.max[0] - roof.min[0]).toBeGreaterThan(cover.max[0] - cover.min[0]);
    expect(roof.max[2] - roof.min[2]).toBeGreaterThan(cover.max[2] - cover.min[2]);
  });

  it('puts the roof top sheet above the skirts so it can rest on the inner cover', () => {
    const roof = readGlbJson(ROOF_MODEL_FILE);
    const top = nodeBounds(roof, ROOF_NODES.top);
    const skirt = nodeBounds(roof, ROOF_NODES.skirtFront);
    const skirtTop = mm(dimensions.roof.height - dimensions.roof.sheetThickness);

    expect(top.min[1]).toBeCloseTo(skirtTop, 4);
    expect(top.max[1] - top.min[1]).toBeCloseTo(mm(dimensions.roof.sheetThickness), 4);
    expect(skirt.max[1]).toBeCloseTo(top.min[1], 4);
    expect(skirt.min[1]).toBeCloseTo(0, 4);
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
