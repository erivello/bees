import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  boxExternalSizeMetres,
  broodBoxExternalSizeMetres,
  dimensions,
  entranceCanopyDrop,
  entranceCanopyWidth,
  millimetresToMetres,
  queenExcluderWireCentres,
  rebateShelfInBox,
  beeLength,
  type Size3,
} from '../src/domain/dimensions';
import { frameRackExternalSize } from '../src/domain/frame-rack';
import {
  BOTTOM_BOARD_MODEL_FILE,
  BOTTOM_BOARD_NODES,
  BROOD_BOX_MODEL_FILE,
  BROOD_BOX_NODES,
  BROOD_FRAME_MODEL_FILE,
  BROOD_FRAME_NODES,
  DRONE_BEE_MATERIALS,
  DRONE_BEE_MODEL_FILE,
  DRONE_BEE_NODES,
  QUEEN_BEE_MATERIALS,
  QUEEN_BEE_MODEL_FILE,
  QUEEN_BEE_NODES,
  ENTRANCE_REDUCER_MODEL_FILE,
  ENTRANCE_REDUCER_NODES,
  FRAME_RACK_MODEL_FILE,
  FRAME_RACK_NODES,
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
  WORKER_BEE_MATERIALS,
  WORKER_BEE_MODEL_FILE,
  WORKER_BEE_NODES,
} from '../src/domain/model-contract';

const GLB_MAGIC = 0x46546c67;
const GLB_JSON_CHUNK = 0x4e4f534a;
const GLB_BIN_CHUNK = 0x004e4942;
const GLTF_FLOAT = 5126;
const GLTF_UNSIGNED_SHORT = 5123;

interface GltfNode {
  name?: string;
  mesh?: number;
  children?: number[];
}

interface GltfPrimitive {
  attributes: { POSITION?: number; TEXCOORD_0?: number };
  indices?: number;
  material?: number;
  mode?: number;
}

interface GltfMesh {
  primitives: GltfPrimitive[];
}

interface GltfMaterial {
  name?: string;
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
  materials?: GltfMaterial[];
  bufferViews?: GltfBufferView[];
  images?: unknown[];
}

interface Glb {
  json: GltfJson;
  bin: Buffer;
  byteLength: number;
}

interface Bounds {
  min: [number, number, number];
  max: [number, number, number];
}

interface ModelSpec {
  fileName: string;
  nodes: readonly string[];
  size: Size3;
  /** Lowest point of the model, when parts hang below its base (default 0). */
  minY?: number;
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

  return { json, bin, byteLength: buffer.length };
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

function nodeMaterialNames(json: GltfJson, nodeName: string): string[] {
  const node = (json.nodes ?? []).find((candidate) => candidate.name === nodeName);
  if (!node || node.mesh === undefined) {
    throw new Error(`GLB has no mesh node "${nodeName}".`);
  }

  const mesh = (json.meshes ?? [])[node.mesh];
  if (!mesh) {
    throw new Error(`GLB node "${nodeName}" has no mesh.`);
  }

  const materials = json.materials ?? [];
  return mesh.primitives
    .map((primitive) => materials[primitive.material ?? -1]?.name)
    .filter((name): name is string => typeof name === 'string');
}

function triangleCount(json: GltfJson): number {
  const accessors = json.accessors ?? [];

  return (json.meshes ?? [])
    .flatMap((mesh) => mesh.primitives)
    .reduce((total, primitive) => {
      if (primitive.mode !== undefined && primitive.mode !== 4) {
        return total;
      }
      const count =
        typeof primitive.indices === 'number'
          ? (accessors[primitive.indices]?.count ?? 0)
          : (accessors[primitive.attributes.POSITION ?? -1]?.count ?? 0);
      return total + Math.floor(count / 3);
    }, 0);
}

/** How far the middle of the queen's dot of paint stands over her back, in millimetres. */
const MARK_THICKNESS = 0.2;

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
    entranceCanopy,
    workerBee,
    droneBee,
    queenBee,
  } = dimensions;
  const broodBoxModel = broodBoxExternalSizeMetres(broodBox);
  const rack = frameRackExternalSize();

  return [
    {
      fileName: BROOD_BOX_MODEL_FILE,
      nodes: Object.values(BROOD_BOX_NODES),
      size: {
        // The canopy projects in front of the box and its sides fold down
        // just outside the box sides, so the model is wider and deeper than
        // the stacking footprint from dimensions.json.
        length: mm(entranceCanopyWidth(entranceCanopy, broodBox)),
        width: broodBoxModel.width + mm(entranceCanopy.projection),
        // The porch side panels reach down to the base of the bottom board.
        height: broodBoxModel.height + mm(bottomBoard.height),
      },
      minY: -mm(bottomBoard.height),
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
      // The runners hang below the board's base and run forward under the
      // landing board.
      size: {
        length: mm(bottomBoard.length),
        width: mm(bottomBoard.width + landingBoard.depth),
        height: mm(bottomBoard.height + bottomBoard.runnerHeight),
      },
      minY: -mm(bottomBoard.runnerHeight),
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
        height: mm(innerCover.height),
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
    {
      fileName: FRAME_RACK_MODEL_FILE,
      nodes: Object.values(FRAME_RACK_NODES),
      size: {
        length: mm(rack.length),
        width: mm(rack.width),
        height: mm(rack.height),
      },
    },
    {
      fileName: WORKER_BEE_MODEL_FILE,
      nodes: Object.values(WORKER_BEE_NODES),
      size: {
        // The bee faces +Z: its feet spread along X, its back is the top and
        // the antennae reach past the face along Z (SPEC §5, §9).
        length: mm(workerBee.legSpan),
        width: mm(beeLength(workerBee) + workerBee.antennaReach),
        height: mm(workerBee.bodyHeight + workerBee.furLength),
      },
    },
    {
      fileName: DRONE_BEE_MODEL_FILE,
      nodes: Object.values(DRONE_BEE_NODES),
      size: {
        length: mm(droneBee.legSpan),
        width: mm(beeLength(droneBee) + droneBee.antennaReach),
        height: mm(droneBee.bodyHeight + droneBee.furLength),
      },
    },
    {
      fileName: QUEEN_BEE_MODEL_FILE,
      nodes: Object.values(QUEEN_BEE_NODES),
      size: {
        length: mm(queenBee.legSpan),
        width: mm(beeLength(queenBee) + queenBee.antennaReach),
        // The dot of paint is the highest point of her back.
        height: mm(queenBee.bodyHeight + MARK_THICKNESS),
      },
    },
  ];
}

describe.each(modelSpecs())('public/models/$fileName', ({ fileName, nodes, size, minY }) => {
  const model = readGlb(fileName);
  const glb = model.json;

  it('contains the documented node names the code looks up', () => {
    const nodeNames = (glb.nodes ?? []).map((node) => node.name);

    for (const expectedName of nodes) {
      expect(nodeNames).toContain(expectedName);
    }
  });

  it('leaves the PBR maps to the external KTX2 texture sets', () => {
    // The GLBs carry geometry and flat PBR fallbacks only; the baked maps are
    // shipped once as KTX2 sets and layered on by the app (ADR 0009).
    expect(glb.images ?? []).toHaveLength(0);
    expect((glb.materials ?? []).length).toBeGreaterThan(0);
  });

  it('is expressed in metres with Y up, matching dimensions.json', () => {
    const bounds = boundsOf(glb);
    expect(bounds.max[0]).toBeGreaterThan(bounds.min[0]);
    expect(bounds.max[1]).toBeGreaterThan(bounds.min[1]);
    expect(bounds.max[2]).toBeGreaterThan(bounds.min[2]);

    expect(bounds.max[0] - bounds.min[0]).toBeCloseTo(size.length, 3);
    expect(bounds.max[1] - bounds.min[1]).toBeCloseTo(size.height, 3);
    expect(bounds.max[2] - bounds.min[2]).toBeCloseTo(size.width, 3);
    expect(bounds.min[1]).toBeCloseTo(minY ?? 0, 3);
    expect(bounds.max[0]).toBeLessThan(2);
  });
});

describe('materials', () => {
  it('uses sheet metal on the roof and the queen-excluder bars', () => {
    const roof = readGlb(ROOF_MODEL_FILE).json;
    for (const node of [
      ROOF_NODES.top,
      ROOF_NODES.skirtFront,
      ROOF_NODES.skirtBack,
      ROOF_NODES.skirtLeft,
      ROOF_NODES.skirtRight,
      ROOF_NODES.hem,
      ROOF_NODES.cornerFolds,
    ]) {
      expect(nodeMaterialNames(roof, node)).toContain('HiveMetal');
    }
    expect(nodeMaterialNames(roof, ROOF_NODES.frame)).toContain('HiveWood');

    const excluder = readGlb(QUEEN_EXCLUDER_MODEL_FILE).json;
    expect(nodeMaterialNames(excluder, QUEEN_EXCLUDER_NODES.straps)).toContain('HiveMetal');
    expect(nodeMaterialNames(excluder, QUEEN_EXCLUDER_NODES.wires)).toContain('HiveMetal');

    const broodBox = readGlb(BROOD_BOX_MODEL_FILE).json;
    expect(nodeMaterialNames(broodBox, BROOD_BOX_NODES.canopy)).toContain('HiveMetal');
    expect(nodeMaterialNames(broodBox, BROOD_BOX_NODES.canopyBatten)).toContain('HivePaint');

    const reducer = readGlb(ENTRANCE_REDUCER_MODEL_FILE).json;
    expect(nodeMaterialNames(reducer, ENTRANCE_REDUCER_NODES.left)).toContain('HiveMetal');
    expect(nodeMaterialNames(reducer, ENTRANCE_REDUCER_NODES.right)).toContain('HiveMetal');

    const tray = readGlb(TRAY_MODEL_FILE).json;
    expect(nodeMaterialNames(tray, TRAY_NODES.base)).toContain('HiveMetal');
  });

  it('builds the entrance reducer as a galvanised comb strip', () => {
    const glb = readGlb(ENTRANCE_REDUCER_MODEL_FILE);
    const { entranceReducer } = dimensions;
    const edges = uniqueSorted(
      nodePositions(glb, ENTRANCE_REDUCER_NODES.left)
        .concat(nodePositions(glb, ENTRANCE_REDUCER_NODES.right))
        .map(([x]) => x),
    );
    const bounds = nodeBounds(glb.json, ENTRANCE_REDUCER_NODES.left);

    // The comb has one more tooth than slot, and its slots are open at the
    // bottom edge while a solid rail closes the top.
    expect(edges.length).toBeGreaterThanOrEqual(2 * (entranceReducer.slotCount + 1));
    expect(bounds.max[1] - bounds.min[1]).toBeCloseTo(mm(entranceReducer.height), 4);
    expect(bounds.min[1]).toBeCloseTo(0, 4);
  });

  it('uses metal for the folding handles and the migratory corner clips', () => {
    const broodBox = readGlb(BROOD_BOX_MODEL_FILE).json;
    expect(nodeMaterialNames(broodBox, BROOD_BOX_NODES.handleLeft)).toContain('HiveMetal');
    expect(nodeMaterialNames(broodBox, BROOD_BOX_NODES.handleRight)).toContain('HiveMetal');
    expect(nodeMaterialNames(broodBox, BROOD_BOX_NODES.cornerClips)).toContain('HiveMetal');

    const superBox = readGlb(SUPER_BOX_MODEL_FILE).json;
    expect(nodeMaterialNames(superBox, SUPER_BOX_NODES.cornerClips)).toContain('HiveMetal');
    expect(nodeMaterialNames(superBox, SUPER_BOX_NODES.handHoldLeft)).toContain('HiveWood');
    expect(nodeMaterialNames(superBox, SUPER_BOX_NODES.handHoldRight)).toContain('HiveWood');

    const bottomBoard = readGlb(BOTTOM_BOARD_MODEL_FILE).json;
    expect(nodeMaterialNames(bottomBoard, BOTTOM_BOARD_NODES.cornerClips)).toContain('HiveMetal');
  });

  it('spreads wax and propolis on wall tops, rims and frame top bars', () => {
    const broodBox = readGlb(BROOD_BOX_MODEL_FILE).json;
    for (const node of [
      BROOD_BOX_NODES.wallFront,
      BROOD_BOX_NODES.wallBack,
      BROOD_BOX_NODES.wallLeft,
      BROOD_BOX_NODES.wallRight,
    ]) {
      expect(nodeMaterialNames(broodBox, node)).toContain('HiveWaxPropolis');
    }

    const broodFrame = readGlb(BROOD_FRAME_MODEL_FILE).json;
    expect(nodeMaterialNames(broodFrame, BROOD_FRAME_NODES.topBar)).toContain('HiveWaxPropolis');

    const superFrame = readGlb(SUPER_FRAME_MODEL_FILE).json;
    expect(nodeMaterialNames(superFrame, SUPER_FRAME_NODES.topBar)).toContain('HiveWaxPropolis');

    const bottomBoard = readGlb(BOTTOM_BOARD_MODEL_FILE).json;
    expect(nodeMaterialNames(bottomBoard, BOTTOM_BOARD_NODES.rimFront)).toContain(
      'HiveWaxPropolis',
    );

    const innerCover = readGlb(INNER_COVER_MODEL_FILE).json;
    expect(nodeMaterialNames(innerCover, INNER_COVER_NODES.board)).toContain('HiveWaxPropolis');
  });

  it('paints the outer faces yellow and leaves the inside bare fir (SPEC 3.3)', () => {
    const broodBox = readGlb(BROOD_BOX_MODEL_FILE).json;
    const superBox = readGlb(SUPER_BOX_MODEL_FILE).json;
    const bottomBoard = readGlb(BOTTOM_BOARD_MODEL_FILE).json;

    // Walls and rims: paint outside, fir inside, wax and propolis on top.
    for (const [glb, node] of [
      [broodBox, BROOD_BOX_NODES.wallFront],
      [broodBox, BROOD_BOX_NODES.wallBack],
      [broodBox, BROOD_BOX_NODES.wallLeft],
      [broodBox, BROOD_BOX_NODES.wallRight],
      [superBox, SUPER_BOX_NODES.wallFront],
      [superBox, SUPER_BOX_NODES.wallBack],
      [superBox, SUPER_BOX_NODES.wallLeft],
      [superBox, SUPER_BOX_NODES.wallRight],
      [bottomBoard, BOTTOM_BOARD_NODES.rimFront],
      [bottomBoard, BOTTOM_BOARD_NODES.rimBack],
      [bottomBoard, BOTTOM_BOARD_NODES.rimLeft],
      [bottomBoard, BOTTOM_BOARD_NODES.rimRight],
    ] as const) {
      const names = nodeMaterialNames(glb, node);
      expect(names).toContain('HivePaint');
      expect(names).toContain('HiveWood');
      expect(names).toContain('HiveWaxPropolis');
    }

    // Small outer parts are painted all over.
    for (const [glb, node] of [
      [broodBox, BROOD_BOX_NODES.porchLeft],
      [broodBox, BROOD_BOX_NODES.porchRight],
      [broodBox, BROOD_BOX_NODES.canopyBatten],
      [bottomBoard, BOTTOM_BOARD_NODES.runnerLeft],
      [bottomBoard, BOTTOM_BOARD_NODES.runnerRight],
      [readGlb(LANDING_BOARD_MODEL_FILE).json, LANDING_BOARD_NODES.board],
    ] as const) {
      expect(nodeMaterialNames(glb, node)).toEqual(['HivePaint']);
    }

    // Inner cover, roof frame, frames and hand-hold liners stay bare fir.
    for (const fileName of [
      INNER_COVER_MODEL_FILE,
      ROOF_MODEL_FILE,
      BROOD_FRAME_MODEL_FILE,
      SUPER_FRAME_MODEL_FILE,
    ]) {
      const glb = readGlb(fileName).json;
      const names = (glb.materials ?? []).map((material) => material.name);
      expect(names).not.toContain('HivePaint');
    }
    expect(nodeMaterialNames(superBox, SUPER_BOX_NODES.handHoldLeft)).not.toContain('HivePaint');
    expect(nodeMaterialNames(superBox, SUPER_BOX_NODES.handHoldRight)).not.toContain('HivePaint');
  });

  it('builds the frame rack from bare fir', () => {
    const rack = readGlb(FRAME_RACK_MODEL_FILE).json;
    const names = (rack.materials ?? []).map((material) => material.name);

    expect(names).toContain('HiveWood');
    expect(names).not.toContain('HivePaint');
    for (const node of [FRAME_RACK_NODES.rails, FRAME_RACK_NODES.legs, FRAME_RACK_NODES.braces]) {
      expect(nodeMaterialNames(rack, node)).toContain('HiveWood');
    }
  });

  it.each([
    ['WorkerBee', WORKER_BEE_MODEL_FILE, WORKER_BEE_NODES, WORKER_BEE_MATERIALS],
    ['DroneBee', DRONE_BEE_MODEL_FILE, DRONE_BEE_NODES, DRONE_BEE_MATERIALS],
    ['QueenBee', QUEEN_BEE_MODEL_FILE, QUEEN_BEE_NODES, QUEEN_BEE_MATERIALS],
  ] as const)(
    'draws the whole %s with one opaque and one sheer material',
    (rootName, fileName, nodes, materials) => {
      const bee = readGlb(fileName).json;
      const { root, contactShadow, fur, wings, ...opaque } = nodes;

      expect(root).toBe(rootName);
      for (const node of Object.values(opaque)) {
        expect(nodeMaterialNames(bee, node)).toEqual([materials.body]);
      }
      for (const node of [contactShadow, fur, wings]) {
        expect(nodeMaterialNames(bee, node)).toEqual([materials.sheer]);
      }
    },
  );
});

describe.each([
  ['worker', WORKER_BEE_MODEL_FILE, WORKER_BEE_NODES],
  ['drone', DRONE_BEE_MODEL_FILE, DRONE_BEE_NODES],
  ['queen', QUEEN_BEE_MODEL_FILE, QUEEN_BEE_NODES],
] as const)('%s legs and wings (SPEC §5.1)', (_, fileName, nodes) => {
  const glb = readGlb(fileName);

  it('roots all six legs inside the thorax, so no open tube end shows', () => {
    const thorax = nodeTriangles(glb, nodes.thorax);
    // Only the root rings come this close to the middle of the body.
    const roots = nodePositions(glb, nodes.legs).filter(
      ([x]) => Math.abs(x) < millimetresToMetres(1),
    );

    expect(roots).toHaveLength(6 * 3);
    for (const root of roots) {
      expect(windingNumber(root, thorax)).toBeCloseTo(1, 1);
    }
  });

  it('rests the wings on the abdomen, never inside it', () => {
    const abdomen = nodeTriangles(glb, nodes.abdomen);
    const steps = 8;
    let inside = 0;
    for (const [a, b, c] of nodeTriangles(glb, nodes.wings)) {
      for (let i = 0; i <= steps; i += 1) {
        for (let j = 0; j <= steps - i; j += 1) {
          const [u, v] = [i / steps, j / steps];
          const at = (axis: 0 | 1 | 2): number => a[axis] * u + b[axis] * v + c[axis] * (1 - u - v);
          if (windingNumber([at(0), at(1), at(2)], abdomen) > 0.5) {
            inside += 1;
          }
        }
      }
    }
    expect(inside).toBe(0);
  });
});

describe('worker bee shape (SPEC §5.1)', () => {
  const glb = readGlb(WORKER_BEE_MODEL_FILE);
  const size = (node: string, axis: 0 | 1 | 2): number => {
    const { min, max } = nodeBounds(glb.json, node);
    return max[axis] - min[axis];
  };

  it('follows the measures of the body in dimensions.json', () => {
    const { workerBee } = dimensions;
    const mm = millimetresToMetres;

    expect(size(WORKER_BEE_NODES.abdomen, 2)).toBeCloseTo(mm(workerBee.abdomenLength), 4);
    expect(size(WORKER_BEE_NODES.abdomen, 0)).toBeLessThanOrEqual(mm(workerBee.abdomenWidth));
    expect(size(WORKER_BEE_NODES.head, 0)).toBeCloseTo(mm(workerBee.headWidth), 4);
    expect(size(WORKER_BEE_NODES.head, 0)).toBeLessThan(size(WORKER_BEE_NODES.thorax, 0));
    expect(size(WORKER_BEE_NODES.thorax, 0)).toBeLessThan(size(WORKER_BEE_NODES.abdomen, 0));
  });

  it('has a triangular face: widest high up, a broad crown, tapering to the mouth', () => {
    // Half width of the head at each height, from the mouth to the crown.
    const widths = new Map<number, number>();
    for (const [x, y] of nodePositions(glb, WORKER_BEE_NODES.head)) {
      widths.set(y, Math.max(widths.get(y) ?? 0, Math.abs(x)));
    }
    const profile = [...widths].sort(([a], [b]) => a - b);
    const [bottom, top] = [profile[0]?.[0] ?? 0, profile.at(-1)?.[0] ?? 0];
    const widest = Math.max(...widths.values());
    const widestAt = profile.findIndex(([, width]) => width === widest);
    const heightOf = (y: number): number => (y - bottom) / (top - bottom);

    expect(heightOf(profile[widestAt]?.[0] ?? 0)).toBeGreaterThan(0.6);
    const taper = profile.slice(0, widestAt + 1).map(([, width]) => width);
    expect(taper).toEqual([...taper].sort((a, b) => a - b));
    // The mouth is narrow and the crown stays broad.
    expect(profile[1]?.[1]).toBeLessThan(widest * 0.4);
    const crown = profile.filter(([y]) => heightOf(y) > 0.9 && heightOf(y) < 1);
    expect(Math.max(...crown.map(([, width]) => width))).toBeGreaterThan(widest * 0.6);
  });

  it('folds thin wings back to just short of the sting', () => {
    const wings = nodeBounds(glb.json, WORKER_BEE_NODES.wings);
    const abdomen = nodeBounds(glb.json, WORKER_BEE_NODES.abdomen);
    const gap = wings.min[2] - abdomen.min[2];
    expect(gap).toBeGreaterThan(0);
    expect(gap).toBeLessThan(millimetresToMetres(1.5));
  });

  it('stays within the vertex and triangle budget of a thousand bees', () => {
    const vertices = positionAccessors(glb.json).reduce(
      (total, accessor) => total + (accessor.count ?? 0),
      0,
    );
    expect(vertices).toBeLessThanOrEqual(420);
    expect(triangleCount(glb.json)).toBeLessThanOrEqual(620);
  });
});

describe('drone shape (SPEC §5.1)', () => {
  const glb = readGlb(DRONE_BEE_MODEL_FILE);
  const mm = millimetresToMetres;
  const size = (node: string, axis: 0 | 1 | 2): number => {
    const { min, max } = nodeBounds(glb.json, node);
    return max[axis] - min[axis];
  };

  it('follows the measures of the body in dimensions.json', () => {
    const { droneBee } = dimensions;

    expect(size(DRONE_BEE_NODES.abdomen, 2)).toBeCloseTo(mm(droneBee.abdomenLength), 4);
    expect(size(DRONE_BEE_NODES.abdomen, 0)).toBeCloseTo(mm(droneBee.abdomenWidth), 4);
    expect(size(DRONE_BEE_NODES.eyes, 0)).toBeCloseTo(mm(droneBee.headWidth), 4);
  });

  it('has huge eyes that meet on top of the head and part around the face', () => {
    const eyes = nodePositions(glb, DRONE_BEE_NODES.eyes);
    const { min, max } = nodeBounds(glb.json, DRONE_BEE_NODES.eyes);
    const head = nodeBounds(glb.json, DRONE_BEE_NODES.head);
    const innerEdge = (low: number, high: number): number => {
      const height = (y: number): number => (y - min[1]) / (max[1] - min[1]);
      // The first half of the node is the right eye, the rest its mirror image.
      const right = eyes.slice(0, eyes.length / 2);
      const band = right.filter(([, y]) => height(y) >= low && height(y) <= high);
      expect(band.length).toBeGreaterThan(0);
      return Math.min(...band.map(([x]) => x * Math.sign(right[0]?.[0] ?? 1)));
    };

    expect(innerEdge(0.7, 0.97)).toBeLessThanOrEqual(0);
    expect(innerEdge(0, 0.35)).toBeGreaterThan(mm(0.3));
    // They rise to the crown and stand wider than the skull between them.
    expect(max[1]).toBeGreaterThanOrEqual(head.max[1] - mm(0.1));
    expect(size(DRONE_BEE_NODES.eyes, 0)).toBeGreaterThan(size(DRONE_BEE_NODES.head, 0) * 1.3);
  });

  it('ends in a blunt abdomen, where the worker tapers to the sting', () => {
    expect(widthNearTip(DRONE_BEE_MODEL_FILE, DRONE_BEE_NODES.abdomen)).toBeGreaterThan(0.75);
    expect(widthNearTip(WORKER_BEE_MODEL_FILE, WORKER_BEE_NODES.abdomen)).toBeLessThan(0.65);
  });

  it('folds long wings back to the tip of the abdomen', () => {
    const wings = nodeBounds(glb.json, DRONE_BEE_NODES.wings);
    const abdomen = nodeBounds(glb.json, DRONE_BEE_NODES.abdomen);
    expect(Math.abs(wings.min[2] - abdomen.min[2])).toBeLessThan(mm(0.3));
  });

  it('costs little more than a worker, though only a few stand on a face', () => {
    const vertices = positionAccessors(glb.json).reduce(
      (total, accessor) => total + (accessor.count ?? 0),
      0,
    );
    expect(vertices).toBeLessThanOrEqual(560);
    expect(triangleCount(glb.json)).toBeLessThanOrEqual(900);
  });
});

describe('queen shape (SPEC §5.1)', () => {
  const glb = readGlb(QUEEN_BEE_MODEL_FILE);
  const mm = millimetresToMetres;
  const bounds = (node: string) => nodeBounds(glb.json, node);

  it('follows the measures of the body in dimensions.json', () => {
    const { queenBee } = dimensions;
    const size = (node: string, axis: 0 | 1 | 2): number =>
      bounds(node).max[axis] - bounds(node).min[axis];

    expect(size(QUEEN_BEE_NODES.abdomen, 2)).toBeCloseTo(mm(queenBee.abdomenLength), 4);
    expect(size(QUEEN_BEE_NODES.abdomen, 0)).toBeCloseTo(mm(queenBee.abdomenWidth), 4);
    expect(size(QUEEN_BEE_NODES.head, 0)).toBeCloseTo(mm(queenBee.headWidth), 4);
  });

  it('tapers to a more slender tip than the worker', () => {
    expect(widthNearTip(QUEEN_BEE_MODEL_FILE, QUEEN_BEE_NODES.abdomen)).toBeLessThan(
      widthNearTip(WORKER_BEE_MODEL_FILE, WORKER_BEE_NODES.abdomen),
    );
  });

  it('leaves the end of her abdomen bare: the wings cover half to two thirds of it', () => {
    const abdomen = bounds(QUEEN_BEE_NODES.abdomen);
    const covered =
      (abdomen.max[2] - bounds(QUEEN_BEE_NODES.wings).min[2]) / (abdomen.max[2] - abdomen.min[2]);
    expect(covered).toBeGreaterThan(0.5);
    expect(covered).toBeLessThan(0.67);
  });

  it('carries the round mark on top of the thorax, above the hair (R3)', () => {
    const mark = bounds(QUEEN_BEE_NODES.mark);
    const thorax = bounds(QUEEN_BEE_NODES.thorax);
    const diameter = mm(dimensions.queenBee.markDiameter);

    expect(mark.max[0] - mark.min[0]).toBeCloseTo(diameter, 4);
    expect(mark.max[2] - mark.min[2]).toBeCloseTo(diameter, 4);
    expect(mark.max[0] + mark.min[0]).toBeCloseTo(0, 5);
    expect(mark.min[2]).toBeGreaterThan(thorax.min[2]);
    expect(mark.max[2]).toBeLessThan(thorax.max[2]);
    expect(mark.max[1]).toBeGreaterThan(bounds(QUEEN_BEE_NODES.fur).max[1]);
  });

  it('stays within a budget fit for the one queen of the colony', () => {
    const vertices = positionAccessors(glb.json).reduce(
      (total, accessor) => total + (accessor.count ?? 0),
      0,
    );
    expect(vertices).toBeLessThanOrEqual(600);
    expect(triangleCount(glb.json)).toBeLessThanOrEqual(950);
  });
});

/** Width of an abdomen in the last fifth of its length, against its widest part. */
function widthNearTip(fileName: string, node: string): number {
  const positions = nodePositions(readGlb(fileName), node);
  const depths = positions.map(([, , z]) => z);
  const [tip, waist] = [Math.min(...depths), Math.max(...depths)];
  const near = positions.filter(([, , z]) => (z - tip) / (waist - tip) < 0.2);
  const half = (points: readonly Point[]): number => Math.max(...points.map(([x]) => Math.abs(x)));
  return half(near) / half(positions);
}

type Point = [number, number, number];

/** The triangles of a node, read through its index buffer. */
function nodeTriangles(glb: Glb, nodeName: string): [Point, Point, Point][] {
  const positions = nodePositions(glb, nodeName);
  const node = (glb.json.nodes ?? []).find((candidate) => candidate.name === nodeName);
  const primitive = glb.json.meshes?.[node?.mesh ?? -1]?.primitives[0];
  const accessor = glb.json.accessors?.[primitive?.indices ?? -1];
  const view = glb.json.bufferViews?.[accessor?.bufferView ?? -1];
  if (!accessor || !view || accessor.componentType !== GLTF_UNSIGNED_SHORT) {
    throw new Error(`GLB node "${nodeName}" has no 16-bit index buffer.`);
  }

  const start = (view.byteOffset ?? 0) + (accessor.byteOffset ?? 0);
  const corner = (index: number): Point =>
    positions[glb.bin.readUInt16LE(start + index * 2)] as Point;
  return Array.from({ length: (accessor.count ?? 0) / 3 }, (_, triangle) => [
    corner(triangle * 3),
    corner(triangle * 3 + 1),
    corner(triangle * 3 + 2),
  ]);
}

/** How many times a closed surface wraps a point: 1 inside, 0 outside. */
function windingNumber(point: Point, triangles: readonly [Point, Point, Point][]): number {
  const dot = (a: Point, b: Point): number => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  let angle = 0;
  for (const triangle of triangles) {
    const [a, b, c] = triangle.map((corner) => [
      corner[0] - point[0],
      corner[1] - point[1],
      corner[2] - point[2],
    ]) as [Point, Point, Point];
    const [la, lb, lc] = [Math.hypot(...a), Math.hypot(...b), Math.hypot(...c)];
    const cross: Point = [
      b[1] * c[2] - b[2] * c[1],
      b[2] * c[0] - b[0] * c[2],
      b[0] * c[1] - b[1] * c[0],
    ];
    angle +=
      2 *
      Math.atan2(dot(a, cross), la * lb * lc + dot(a, b) * lc + dot(a, c) * lb + dot(b, c) * la);
  }
  return angle / (4 * Math.PI);
}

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
    const boardJson = readGlbJson(BOTTOM_BOARD_MODEL_FILE);
    const board = boundsOf(boardJson);
    const rimFront = nodeBounds(boardJson, BOTTOM_BOARD_NODES.rimFront);
    const rimBack = nodeBounds(boardJson, BOTTOM_BOARD_NODES.rimBack);
    const landing = boundsOf(readGlbJson(LANDING_BOARD_MODEL_FILE));
    const boardDepth = rimFront.max[2] - rimBack.min[2];
    const landingDepth = landing.max[2] - landing.min[2];
    const clipProud = mm(dimensions.hardware.cornerClipProud);
    const expectedDepth = dimensions.bottomBoard.width + dimensions.landingBoard.depth;

    expect(board.max[0] - board.min[0]).toBeCloseTo(
      mm(dimensions.bottomBoard.length) + 2 * clipProud,
      4,
    );
    expect(boardDepth + landingDepth).toBeCloseTo(mm(expectedDepth), 4);

    // The runners under the board span the same depth, landing board included.
    for (const node of [BOTTOM_BOARD_NODES.runnerLeft, BOTTOM_BOARD_NODES.runnerRight]) {
      const runner = nodeBounds(boardJson, node);
      expect(runner.max[2] - runner.min[2]).toBeCloseTo(mm(expectedDepth), 4);
      expect(runner.min[2]).toBeCloseTo(rimBack.min[2], 4);
      expect(runner.max[1]).toBeCloseTo(0, 4);
      expect(runner.min[1]).toBeCloseTo(-mm(dimensions.bottomBoard.runnerHeight), 4);
      expect(runner.max[0] - runner.min[0]).toBeCloseTo(mm(dimensions.bottomBoard.runnerWidth), 4);
    }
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

describe('model budget', () => {
  it('keeps every committed GLB under 1 MB in total', () => {
    const total = modelSpecs().reduce((sum, spec) => sum + readGlb(spec.fileName).byteLength, 0);
    expect(total).toBeLessThan(1024 * 1024);
  });
});

describe('top of the hive', () => {
  it('overhangs the roof beyond the inner cover on every side', () => {
    const roof = boundsOf(readGlb(ROOF_MODEL_FILE).json);
    const cover = boundsOf(readGlb(INNER_COVER_MODEL_FILE).json);

    expect(roof.max[0] - roof.min[0]).toBeGreaterThan(cover.max[0] - cover.min[0]);
    expect(roof.max[2] - roof.min[2]).toBeGreaterThan(cover.max[2] - cover.min[2]);
  });

  it('puts the roof top sheet above the skirts so it can rest on the inner cover', () => {
    const roof = readGlb(ROOF_MODEL_FILE).json;
    const top = nodeBounds(roof, ROOF_NODES.top);
    const skirt = nodeBounds(roof, ROOF_NODES.skirtFront);
    const skirtTop = mm(dimensions.roof.height - dimensions.roof.sheetThickness);

    expect(top.min[1]).toBeCloseTo(skirtTop, 4);
    expect(top.max[1] - top.min[1]).toBeCloseTo(mm(dimensions.roof.sheetThickness), 4);
    expect(skirt.max[1]).toBeCloseTo(top.min[1], 4);
    expect(skirt.min[1]).toBeCloseTo(0, 4);
  });
});

describe('inner cover tray', () => {
  it('is a tray with a base board and a rim, closed to the top height', () => {
    const cover = readGlbJson(INNER_COVER_MODEL_FILE);
    const board = nodeBounds(cover, INNER_COVER_NODES.board);
    const rim = nodeBounds(cover, INNER_COVER_NODES.rim);
    const { innerCover } = dimensions;

    expect(board.max[1] - board.min[1]).toBeCloseTo(mm(innerCover.boardThickness), 4);
    expect(rim.min[1]).toBeCloseTo(mm(innerCover.boardThickness), 4);
    expect(rim.max[1]).toBeCloseTo(mm(innerCover.height), 4);
    expect(rim.max[0] - rim.min[0]).toBeCloseTo(mm(innerCover.length), 4);
    expect(rim.max[2] - rim.min[2]).toBeCloseTo(mm(innerCover.width), 4);
  });

  it('cuts a round central feeder hole through the base board', () => {
    const board = nodePositions(readGlb(INNER_COVER_MODEL_FILE), INNER_COVER_NODES.board);
    const holeRadius = mm(dimensions.innerCover.holeDiameter / 2);
    const radii = board.map(([x, , z]) => Math.hypot(x, z));
    const onCircle = radii.filter((radius) => Math.abs(radius - holeRadius) < 1e-6);

    expect(Math.min(...radii)).toBeCloseTo(holeRadius, 4);
    expect(onCircle.length).toBeGreaterThanOrEqual(8);
  });
});

describe('box hardware', () => {
  it('folds a metal handle flat on each brood box long side', () => {
    const glb = readGlb(BROOD_BOX_MODEL_FILE);
    const external = boxExternalSizeMetres(dimensions.broodBox);
    const left = nodeBounds(glb.json, BROOD_BOX_NODES.handleLeft);
    const right = nodeBounds(glb.json, BROOD_BOX_NODES.handleRight);

    expect(left.min[0]).toBeCloseTo(-external.length / 2, 3);
    expect(right.max[0]).toBeCloseTo(external.length / 2, 3);
    expect(left.max[1] - left.min[1]).toBeCloseTo(mm(dimensions.hardware.handleHeight), 3);
    expect(left.max[2] - left.min[2]).toBeCloseTo(mm(dimensions.hardware.handleWidth), 3);
    expect(right.max[1] - right.min[1]).toBeCloseTo(mm(dimensions.hardware.handleHeight), 3);
    expect(right.max[2] - right.min[2]).toBeCloseTo(mm(dimensions.hardware.handleWidth), 3);
  });

  it('recesses a hand-hold into each super long side', () => {
    const glb = readGlb(SUPER_BOX_MODEL_FILE);
    const external = boxExternalSizeMetres(dimensions.superBox);
    const depth = mm(dimensions.hardware.handholdDepth);
    const liner = mm(dimensions.hardware.handholdLinerThickness);
    const left = nodeBounds(glb.json, SUPER_BOX_NODES.handHoldLeft);
    const right = nodeBounds(glb.json, SUPER_BOX_NODES.handHoldRight);

    expect(left.min[0]).toBeCloseTo(-external.length / 2 + depth - liner, 3);
    expect(right.max[0]).toBeCloseTo(external.length / 2 - depth + liner, 3);
    expect(left.max[1] - left.min[1]).toBeCloseTo(mm(dimensions.hardware.handholdHeight), 3);
    expect(right.max[1] - right.min[1]).toBeCloseTo(mm(dimensions.hardware.handholdHeight), 3);
  });

  it('keeps the bottom-board clips outside the entrance and the tray slot', () => {
    const glb = readGlb(BOTTOM_BOARD_MODEL_FILE);
    const clipXs = uniqueSorted(
      nodePositions(glb, BOTTOM_BOARD_NODES.cornerClips).map(([x]) => Math.abs(x)),
    );
    const openingHalfWidth = Math.max(
      mm(dimensions.entranceReducer.width / 2),
      mm(dimensions.bottomBoard.trayLength / 2),
    );

    expect(Math.min(...clipXs)).toBeGreaterThan(openingHalfWidth);
  });

  it('clips all four corners of the bottom board, brood box and super', () => {
    const proud = mm(dimensions.hardware.cornerClipProud);
    const specs = [
      {
        file: BOTTOM_BOARD_MODEL_FILE,
        node: BOTTOM_BOARD_NODES.cornerClips,
        length: mm(dimensions.bottomBoard.length),
        width: mm(dimensions.bottomBoard.width),
        top: mm(dimensions.bottomBoard.height),
      },
      {
        file: BROOD_BOX_MODEL_FILE,
        node: BROOD_BOX_NODES.cornerClips,
        length: boxExternalSizeMetres(dimensions.broodBox).length,
        width: boxExternalSizeMetres(dimensions.broodBox).width,
        top: mm(dimensions.broodBox.wallHeight),
      },
      {
        file: SUPER_BOX_MODEL_FILE,
        node: SUPER_BOX_NODES.cornerClips,
        length: boxExternalSizeMetres(dimensions.superBox).length,
        width: boxExternalSizeMetres(dimensions.superBox).width,
        top: mm(dimensions.superBox.wallHeight),
      },
    ];

    for (const { file, node, length, width, top } of specs) {
      const clips = nodeBounds(readGlbJson(file), node);

      expect(clips.min[0]).toBeCloseTo(-length / 2 - proud, 3);
      expect(clips.max[0]).toBeCloseTo(length / 2 + proud, 3);
      expect(clips.min[2]).toBeCloseTo(-width / 2 - proud, 3);
      expect(clips.max[2]).toBeCloseTo(width / 2 + proud, 3);
      expect(clips.max[1]).toBeCloseTo(top, 3);
      expect(clips.max[1] - clips.min[1]).toBeCloseTo(mm(dimensions.hardware.cornerClipHeight), 3);
    }
  });
});

describe('entrance canopy', () => {
  it('bends a galvanised sheet high on the brood box front wall', () => {
    const glb = readGlb(BROOD_BOX_MODEL_FILE);
    const canopy = nodeBounds(glb.json, BROOD_BOX_NODES.canopy);
    const batten = nodeBounds(glb.json, BROOD_BOX_NODES.canopyBatten);
    const { entranceCanopy, broodBox, hardware } = dimensions;
    const external = boxExternalSizeMetres(broodBox);
    const wall = external.width / 2;
    const mount = mm(entranceCanopy.mountHeight);
    const drop = mm(entranceCanopyDrop(entranceCanopy));
    const slope = (entranceCanopy.slopeDegrees * Math.PI) / 180;

    // The sheet's sides fold down outside the porch side panels.
    expect(canopy.max[0] - canopy.min[0]).toBeCloseTo(
      mm(entranceCanopyWidth(entranceCanopy, broodBox)),
      4,
    );
    expect(canopy.min[2]).toBeCloseTo(wall, 4);
    expect(canopy.max[2]).toBeCloseTo(wall + mm(entranceCanopy.projection), 4);
    // From the top of the flange folded up the wall down to the lowest folded
    // edge at the front.
    expect(canopy.max[1]).toBeCloseTo(
      mount + mm(entranceCanopy.sheetThickness + entranceCanopy.backFlangeHeight),
      4,
    );
    expect(canopy.min[1]).toBeCloseTo(
      Math.min(
        mount - drop - mm(entranceCanopy.frontLipHeight),
        mount - drop + mm(entranceCanopy.sheetThickness - entranceCanopy.sideFlangeHeight),
      ),
      4,
    );
    // The flange stays below the corner clips at the top of the box.
    expect(canopy.max[1]).toBeLessThan(external.height - mm(hardware.cornerClipHeight));

    // The wooden batten sits under the sheet, against the front wall, between
    // the porch side panels.
    const battenTop = mount - mm(entranceCanopy.battenDepth) * Math.tan(slope);
    expect(batten.max[0] - batten.min[0]).toBeCloseTo(
      external.length - 2 * mm(entranceCanopy.sidePanelThickness),
      4,
    );
    expect(batten.min[2]).toBeCloseTo(wall, 4);
    expect(batten.max[2]).toBeCloseTo(wall + mm(entranceCanopy.battenDepth), 4);
    expect(batten.max[1]).toBeCloseTo(battenTop, 4);
    expect(batten.min[1]).toBeCloseTo(battenTop - mm(entranceCanopy.battenHeight), 4);
  });

  it('rests the canopy on wooden porch side panels flush with the box sides', () => {
    const glb = readGlb(BROOD_BOX_MODEL_FILE);
    const { entranceCanopy, broodBox } = dimensions;
    const external = boxExternalSizeMetres(broodBox);
    const wall = external.width / 2;
    const slope = (entranceCanopy.slopeDegrees * Math.PI) / 180;
    const thickness = mm(entranceCanopy.sidePanelThickness);
    const depth = mm(entranceCanopy.sidePanelDepth);

    for (const [node, outer] of [
      [BROOD_BOX_NODES.porchLeft, -external.length / 2],
      [BROOD_BOX_NODES.porchRight, external.length / 2],
    ] as const) {
      expect(nodeMaterialNames(glb.json, node)).toContain('HivePaint');
      const panel = nodeBounds(glb.json, node);
      expect(Math.min(Math.abs(panel.min[0] - outer), Math.abs(panel.max[0] - outer))).toBeCloseTo(
        0,
        4,
      );
      expect(panel.max[0] - panel.min[0]).toBeCloseTo(thickness, 4);
      expect(panel.min[2]).toBeCloseTo(wall, 4);
      expect(panel.max[2]).toBeCloseTo(wall + depth, 4);
      // From the base of the bottom board up to the underside of the sheet
      // at the wall, flush at the front with the landing board.
      expect(panel.min[1]).toBeCloseTo(-mm(dimensions.bottomBoard.height), 4);
      expect(panel.max[1]).toBeCloseTo(mm(entranceCanopy.mountHeight), 4);
      expect(panel.max[1] - depth * Math.tan(slope)).toBeGreaterThan(0);
      expect(depth).toBeCloseTo(mm(dimensions.landingBoard.depth), 6);
    }
  });

  it('leaves the walls on the stacking footprint', () => {
    const glb = readGlb(BROOD_BOX_MODEL_FILE);
    const external = boxExternalSizeMetres(dimensions.broodBox);
    const front = nodeBounds(glb.json, BROOD_BOX_NODES.wallFront);
    const back = nodeBounds(glb.json, BROOD_BOX_NODES.wallBack);
    const left = nodeBounds(glb.json, BROOD_BOX_NODES.wallLeft);
    const right = nodeBounds(glb.json, BROOD_BOX_NODES.wallRight);

    expect(front.max[2]).toBeCloseTo(external.width / 2, 4);
    expect(back.min[2]).toBeCloseTo(-external.width / 2, 4);
    expect(left.min[0]).toBeCloseTo(-external.length / 2, 4);
    expect(right.max[0]).toBeCloseTo(external.length / 2, 4);
  });
});

describe('galvanised tray', () => {
  it('bends the tray from a sheet with folded rims around its edges', () => {
    const glb = readGlb(TRAY_MODEL_FILE);
    const { bottomBoard } = dimensions;
    const positions = nodePositions(glb, TRAY_NODES.base);
    const heights = uniqueSorted(positions.map(([, y]) => y));
    const sheetThickness = mm(bottomBoard.traySheetThickness);
    const baseTop = sheetThickness;
    const rimTop = mm(bottomBoard.trayHeight);
    const halfLength = mm(bottomBoard.trayLength) / 2;
    const halfWidth = mm(bottomBoard.trayWidth) / 2;

    expect(heights[0]).toBeCloseTo(0, 6);
    expect(heights[heights.length - 1]).toBeCloseTo(rimTop, 6);
    expect(heights.some((height) => Math.abs(height - baseTop) < 1e-6)).toBe(true);

    // The base is a full sheet, while the rims rise as thin walls around its
    // edges and leave the tray hollow inside.
    const rimVertices = positions.filter(([, y]) => Math.abs(y - rimTop) < 1e-6);
    expect(rimVertices.length).toBeGreaterThan(0);
    expect(rimVertices.some(([x]) => Math.abs(Math.abs(x) - halfLength) < 1e-6)).toBe(true);
    expect(rimVertices.some(([, , z]) => Math.abs(Math.abs(z) - halfWidth) < 1e-6)).toBe(true);
    for (const [x, , z] of rimVertices) {
      const insideLength = Math.abs(x) < halfLength - sheetThickness - 1e-6;
      const insideWidth = Math.abs(z) < halfWidth - sheetThickness - 1e-6;
      expect(insideLength && insideWidth).toBe(false);
    }
  });
});

describe('frameless bar queen excluder', () => {
  it('is a galvanised grid with no wooden rim or bars', () => {
    const glb = readGlbJson(QUEEN_EXCLUDER_MODEL_FILE);
    const materials = new Set(
      (glb.meshes ?? []).flatMap((mesh) =>
        mesh.primitives.map((primitive) => (glb.materials ?? [])[primitive.material ?? -1]?.name),
      ),
    );

    expect(materials).toContain('HiveMetal');
    expect(materials).not.toContain('HiveWood');
    expect(materials).not.toContain('HiveWaxPropolis');
  });

  it('lays round wires front to back, on the pitch, over the flat straps', () => {
    const glb = readGlb(QUEEN_EXCLUDER_MODEL_FILE);
    const { queenExcluder } = dimensions;
    const wires = nodeBounds(glb.json, QUEEN_EXCLUDER_NODES.wires);
    const centres = queenExcluderWireCentres(queenExcluder);
    const wireXs = nodePositions(glb, QUEEN_EXCLUDER_NODES.wires).map(([x]) => x);
    const halfDiameter = mm(queenExcluder.wireDiameter) / 2;

    // The wires span the full 500 mm depth, parallel to the frame top bars.
    expect(wires.max[2] - wires.min[2]).toBeCloseTo(mm(queenExcluder.width), 4);
    // Each wire sits on top of the straps, adding its diameter to the height.
    expect(wires.min[1]).toBeCloseTo(mm(queenExcluder.strapThickness), 4);
    expect(wires.max[1]).toBeCloseTo(mm(queenExcluder.thickness), 4);
    expect(wires.max[1] - wires.min[1]).toBeCloseTo(mm(queenExcluder.wireDiameter), 4);

    expect(wires.min[0]).toBeCloseTo(mm(centres[0] ?? 0) - halfDiameter, 4);
    expect(wires.max[0]).toBeCloseTo(mm(centres[centres.length - 1] ?? 0) + halfDiameter, 4);
    for (const centre of centres) {
      expect(wireXs.some((x) => Math.abs(x - mm(centre)) < 1e-6)).toBe(true);
    }
  });

  it('runs seven flat straps across the length, one on each edge', () => {
    const glb = readGlb(QUEEN_EXCLUDER_MODEL_FILE);
    const { queenExcluder } = dimensions;
    const straps = nodeBounds(glb.json, QUEEN_EXCLUDER_NODES.straps);
    const edges = uniqueSorted(nodePositions(glb, QUEEN_EXCLUDER_NODES.straps).map(([, , z]) => z));

    expect(edges).toHaveLength(queenExcluder.strapCount * 2);
    expect(straps.max[0] - straps.min[0]).toBeCloseTo(mm(queenExcluder.length), 4);
    expect(straps.max[2] - straps.min[2]).toBeCloseTo(mm(queenExcluder.width), 4);
    expect(straps.min[1]).toBeCloseTo(0, 4);
    expect(straps.max[1] - straps.min[1]).toBeCloseTo(mm(queenExcluder.strapThickness), 4);
  });

  it('keeps the excluder low-poly for mobile', () => {
    expect(triangleCount(readGlbJson(QUEEN_EXCLUDER_MODEL_FILE))).toBeLessThanOrEqual(2500);
  });
});

describe('bottom board vertical layout', () => {
  it('keeps the screen at or below the entrance floor and the tray under the screen', () => {
    const bottomBoard = readGlb(BOTTOM_BOARD_MODEL_FILE).json;
    const tray = readGlb(TRAY_MODEL_FILE).json;
    const screen = nodeBounds(bottomBoard, BOTTOM_BOARD_NODES.screen);
    const trayBounds = nodeBounds(tray, TRAY_NODES.base);
    const entranceFloor = mm(dimensions.bottomBoard.height - dimensions.entranceReducer.height);

    expect(screen.max[1]).toBeLessThanOrEqual(entranceFloor + 1e-6);
    expect(trayBounds.max[1]).toBeLessThanOrEqual(screen.min[1] + 1e-6);
  });
});
