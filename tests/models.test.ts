import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  boxExternalSizeMetres,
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
const GLB_BINARY_CHUNK = 0x004e4942;
const MAX_TEXTURE_SIZE = 512;

interface GltfNode {
  name?: string;
  mesh?: number;
  children?: number[];
}

interface GltfPrimitive {
  attributes: { POSITION?: number; TEXCOORD_0?: number };
  material?: number;
}

interface GltfMesh {
  primitives: GltfPrimitive[];
}

interface GltfMaterial {
  name?: string;
  pbrMetallicRoughness?: {
    baseColorTexture?: { index?: number };
  };
}

interface GltfTexture {
  source?: number;
}

interface GltfImage {
  mimeType?: string;
  bufferView?: number;
}

interface GltfBufferView {
  byteOffset?: number;
  byteLength?: number;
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
  materials?: GltfMaterial[];
  textures?: GltfTexture[];
  images?: GltfImage[];
  bufferViews?: GltfBufferView[];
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

interface GlbContents {
  json: GltfJson;
  binary: Buffer;
  byteLength: number;
}

function readGlb(fileName: string): GlbContents {
  const filePath = resolve(process.cwd(), 'public/models', fileName);
  const buffer = readFileSync(filePath);
  expect(buffer.readUInt32LE(0)).toBe(GLB_MAGIC);
  expect(buffer.readUInt32LE(16)).toBe(GLB_JSON_CHUNK);

  const jsonLength = buffer.readUInt32LE(12);
  const jsonText = buffer.toString('utf8', 20, 20 + jsonLength);
  const binaryHeader = 20 + jsonLength;
  expect(buffer.readUInt32LE(binaryHeader + 4)).toBe(GLB_BINARY_CHUNK);

  const binaryLength = buffer.readUInt32LE(binaryHeader);
  return {
    json: JSON.parse(jsonText) as GltfJson,
    binary: buffer.subarray(binaryHeader + 8, binaryHeader + 8 + binaryLength),
    byteLength: buffer.length,
  };
}

function jpegSize(bytes: Buffer): { width: number; height: number } {
  let offset = 2;

  while (offset + 9 < bytes.length) {
    if (bytes[offset] !== 0xff) {
      offset += 1;
      continue;
    }

    const marker = bytes[offset + 1] ?? 0;
    if (marker === 0xd8 || marker === 0xd9) {
      offset += 2;
      continue;
    }

    const length = bytes.readUInt16BE(offset + 2);
    const isStartOfFrame = marker >= 0xc0 && marker <= 0xc3;
    if (isStartOfFrame) {
      return {
        height: bytes.readUInt16BE(offset + 5),
        width: bytes.readUInt16BE(offset + 7),
      };
    }
    offset += 2 + length;
  }

  throw new Error('JPEG has no start-of-frame marker.');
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
        length: mm(superBox.topBarLength),
        width: mm(
          Math.max(superFrame.topBarDepth, superFrame.sideBarDepth, superFrame.bottomBarDepth),
        ),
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
  const model = readGlb(fileName);
  const glb = model.json;

  it('contains the documented node names the code looks up', () => {
    const nodeNames = (glb.nodes ?? []).map((node) => node.name);

    for (const expectedName of nodes) {
      expect(nodeNames).toContain(expectedName);
    }
  });

  it('uses small JPEG PBR base colour textures', () => {
    const materials = glb.materials ?? [];
    const textures = glb.textures ?? [];
    const images = glb.images ?? [];
    const bufferViews = glb.bufferViews ?? [];
    const binary = model.binary;

    const textureIndices = materials
      .map((material) => material.pbrMetallicRoughness?.baseColorTexture?.index)
      .filter((index): index is number => typeof index === 'number');

    expect(textureIndices.length).toBeGreaterThan(0);

    for (const textureIndex of textureIndices) {
      const imageIndex = textures[textureIndex]?.source;
      expect(imageIndex).toBeDefined();

      const image = images[imageIndex ?? -1];
      expect(image?.mimeType).toBe('image/jpeg');

      const view = bufferViews[image?.bufferView ?? -1];
      expect(view).toBeDefined();

      const start = view?.byteOffset ?? 0;
      const end = start + (view?.byteLength ?? 0);
      const size = jpegSize(binary.subarray(start, end));

      expect(size.width).toBeLessThanOrEqual(MAX_TEXTURE_SIZE);
      expect(size.height).toBeLessThanOrEqual(MAX_TEXTURE_SIZE);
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

describe('materials', () => {
  it('uses sheet metal on the roof and the queen-excluder bars', () => {
    const roof = readGlb(ROOF_MODEL_FILE).json;
    for (const node of [
      ROOF_NODES.top,
      ROOF_NODES.skirtFront,
      ROOF_NODES.skirtBack,
      ROOF_NODES.skirtLeft,
      ROOF_NODES.skirtRight,
    ]) {
      expect(nodeMaterialNames(roof, node)).toContain('HiveMetal');
    }

    const excluder = readGlb(QUEEN_EXCLUDER_MODEL_FILE).json;
    expect(nodeMaterialNames(excluder, QUEEN_EXCLUDER_NODES.bars)).toContain('HiveMetal');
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

    const excluder = readGlb(QUEEN_EXCLUDER_MODEL_FILE).json;
    expect(nodeMaterialNames(excluder, QUEEN_EXCLUDER_NODES.rim)).toContain('HiveWaxPropolis');
  });

  it('exports texture coordinates for every textured primitive', () => {
    for (const { fileName } of modelSpecs()) {
      const { json } = readGlb(fileName);
      const materials = json.materials ?? [];

      for (const mesh of json.meshes ?? []) {
        for (const primitive of mesh.primitives) {
          const material = materials[primitive.material ?? -1];
          if (material?.pbrMetallicRoughness?.baseColorTexture) {
            expect(primitive.attributes.TEXCOORD_0).toBeDefined();
          }
        }
      }
    }
  });
});

describe('model budget', () => {
  it('keeps every committed GLB under 3 MB in total', () => {
    const total = modelSpecs().reduce((sum, spec) => sum + readGlb(spec.fileName).byteLength, 0);
    expect(total).toBeLessThan(3 * 1024 * 1024);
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
