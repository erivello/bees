import {
  BufferGeometry,
  Color,
  DoubleSide,
  Float32BufferAttribute,
  Group,
  InstancedMesh,
  Matrix4,
  Vector3,
} from 'three';
import { MeshStandardNodeMaterial } from 'three/webgpu';
import { skipScreenSpaceAO } from '../environment/screen-space-ao';
import {
  broodComb,
  combRowSpacing,
  type CellContent,
  type Comb,
  type FrameFace,
} from '../../domain/comb';
import { dimensions, millimetresToMetres } from '../../domain/dimensions';

/** Face and back colours of the three cell kinds of this first slice. */
const CONTENT_COLOURS: Record<CellContent, number> = {
  empty: 0xc8a86b,
  capped: 0x8a5a30,
  honey: 0xcf8424,
};

const WALL_COLOUR: readonly number[] = [0.96, 0.9, 0.78];
const FLOOR_COLOUR: readonly number[] = [0.34, 0.26, 0.18];
const WAX_ROUGHNESS = 0.9;

/** A built comb face, ready to hang on a frame, plus its GPU resources. */
export interface CombMesh {
  readonly group: Group;
  dispose(): void;
}

function pushVertex(
  positions: number[],
  normals: number[],
  colors: number[],
  point: Vector3,
  normal: Vector3,
  colour: readonly number[],
): void {
  positions.push(point.x, point.y, point.z);
  normals.push(normal.x, normal.y, normal.z);
  colors.push(colour[0] ?? 1, colour[1] ?? 1, colour[2] ?? 1);
}

function pushTriangle(
  positions: number[],
  normals: number[],
  colors: number[],
  a: Vector3,
  b: Vector3,
  c: Vector3,
  normal: Vector3,
  colour: readonly number[],
): void {
  pushVertex(positions, normals, colors, a, normal, colour);
  pushVertex(positions, normals, colors, b, normal, colour);
  pushVertex(positions, normals, colors, c, normal, colour);
}

/**
 * Builds one hexagonal cell cavity as a real 3D shape: six wax walls running
 * from the comb midrib to the opening, a floor at the bottom of the cell and,
 * for capped brood and honey, a cap near the opening. The cell opens towards
 * +X in the frame's local space (the comb plane is Y/Z, the faces look along
 * ±X). Vertex colours darken the floor so the depth reads at a grazing angle.
 */
function buildCellGeometry(
  content: CellContent,
  cellSize: number,
  cellDepth: number,
  wallThickness: number,
): BufferGeometry {
  const positions: number[] = [];
  const normals: number[] = [];
  const colors: number[] = [];
  const radius = cellSize / Math.sqrt(3);
  const back = 0;
  const front = cellDepth;

  const ring: Vector3[] = [];
  for (let corner = 0; corner < 6; corner += 1) {
    const angle = Math.PI / 6 + (corner * Math.PI) / 3;
    ring.push(new Vector3(0, radius * Math.sin(angle), radius * Math.cos(angle)));
  }

  // Six wax walls, each a quad from the back ring to the front ring.
  for (let corner = 0; corner < 6; corner += 1) {
    const a = ring[corner] as Vector3;
    const b = ring[(corner + 1) % 6] as Vector3;
    const midpointY = (a.y + b.y) / 2;
    const midpointZ = (a.z + b.z) / 2;
    const length = Math.hypot(midpointY, midpointZ) || 1;
    const normal = new Vector3(0, midpointY / length, midpointZ / length);

    const aBack = new Vector3(back, a.y, a.z);
    const bBack = new Vector3(back, b.y, b.z);
    const aFront = new Vector3(front, a.y, a.z);
    const bFront = new Vector3(front, b.y, b.z);

    pushTriangle(positions, normals, colors, aBack, bBack, bFront, normal, WALL_COLOUR);
    pushTriangle(positions, normals, colors, aBack, bFront, aFront, normal, WALL_COLOUR);
  }

  // The floor of the cell, seen at the bottom when looking into the opening.
  const floorNormal = new Vector3(1, 0, 0);
  const floorCentre = new Vector3(back, 0, 0);
  for (let corner = 0; corner < 6; corner += 1) {
    const a = ring[corner] as Vector3;
    const b = ring[(corner + 1) % 6] as Vector3;
    pushTriangle(
      positions,
      normals,
      colors,
      floorCentre,
      new Vector3(back, a.y, a.z),
      new Vector3(back, b.y, b.z),
      floorNormal,
      FLOOR_COLOUR,
    );
  }

  // Capped brood and capped honey close the cell near the opening.
  if (content !== 'empty') {
    const capX = Math.max(back, front - wallThickness);
    const capCentre = new Vector3(capX, 0, 0);
    for (let corner = 0; corner < 6; corner += 1) {
      const a = ring[corner] as Vector3;
      const b = ring[(corner + 1) % 6] as Vector3;
      pushTriangle(
        positions,
        normals,
        colors,
        capCentre,
        new Vector3(capX, a.y, a.z),
        new Vector3(capX, b.y, b.z),
        floorNormal,
        WALL_COLOUR,
      );
    }
  }

  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new Float32BufferAttribute(positions, 3));
  geometry.setAttribute('normal', new Float32BufferAttribute(normals, 3));
  geometry.setAttribute('color', new Float32BufferAttribute(colors, 3));
  return geometry;
}

/** How far apart the two cell layers of a comb sit on either side of its midrib. */
const MIDRIB_OFFSET_MM = dimensions.comb.midribThickness / 2;

interface FaceResources {
  readonly geometries: Map<CellContent, BufferGeometry>;
  readonly materials: Map<CellContent, MeshStandardNodeMaterial>;
}

function createFaceResources(
  cellSize: number,
  cellDepth: number,
  wallThickness: number,
): FaceResources {
  const geometries = new Map<CellContent, BufferGeometry>();
  const materials = new Map<CellContent, MeshStandardNodeMaterial>();

  for (const content of ['empty', 'capped', 'honey'] as const) {
    geometries.set(content, buildCellGeometry(content, cellSize, cellDepth, wallThickness));
    const material = new MeshStandardNodeMaterial();
    material.color = new Color(CONTENT_COLOURS[content]);
    material.roughness = WAX_ROUGHNESS;
    material.metalness = 0;
    material.side = DoubleSide;
    material.vertexColors = true;
    skipScreenSpaceAO(material);
    materials.set(content, material);
  }

  return { geometries, materials };
}

/** Places one comb face's instanced cells in the frame's local Y/Z plane. */
function createFace(
  face: FrameFace,
  comb: Comb,
  resources: FaceResources,
  cellSize: number,
): Group {
  const group = new Group();
  group.name = `Comb_${face}`;

  const { columns, rows, cells } = comb;

  // Group the instances by content so each kind is one draw call (ADR 0005).
  const buckets = new Map<CellContent, number[]>();
  for (const content of ['empty', 'capped', 'honey'] as const) {
    buckets.set(content, []);
  }

  const rowSpacing = combRowSpacing(cellSize);
  for (let row = 0; row < rows; row += 1) {
    const y = ((rows - 1) / 2 - row) * rowSpacing;
    const rowOffset = (row % 2) * 0.5;
    for (let column = 0; column < columns; column += 1) {
      const z = (column - (columns - 1) / 2 + rowOffset) * cellSize;
      const content = cells[row * columns + column] ?? 'empty';
      const bucket = buckets.get(content);
      if (bucket) {
        bucket.push(y, z);
      }
    }
  }

  const matrix = new Matrix4();
  for (const [content, placements] of buckets) {
    const count = placements.length / 2;
    if (count === 0) {
      continue;
    }
    const geometry = resources.geometries.get(content);
    const material = resources.materials.get(content);
    if (!geometry || !material) {
      continue;
    }

    const mesh = new InstancedMesh(geometry, material, count);
    mesh.name = `Comb_${content}_${face}`;
    mesh.castShadow = true;
    mesh.receiveShadow = true;

    for (let index = 0; index < count; index += 1) {
      matrix.makeTranslation(0, placements[index * 2] ?? 0, placements[index * 2 + 1] ?? 0);
      mesh.setMatrixAt(index, matrix);
    }
    mesh.instanceMatrix.needsUpdate = true;
    group.add(mesh);
  }

  // The back face mirrors the front one across the midrib, opening towards -X.
  if (face === 'back') {
    group.rotation.y = Math.PI;
  }

  return group;
}

/**
 * Builds both faces of a brood frame's comb, numbered from the left of the
 * entrance, as instanced 3D hexagonal cells (R5, ADR 0005). Contents come from
 * the pure spring colony in the domain (ADR 0004), never from the renderer.
 * The returned group is centred on the comb and sits in the frame's local
 * space, ready to be hung under the top bar.
 */
export function createComb(frameNumber: number): CombMesh {
  const { cellSize, cellDepth, wallThickness } = dimensions.comb;
  const cellSizeMetres = millimetresToMetres(cellSize);
  const cellDepthMetres = millimetresToMetres(cellDepth);
  const wallThicknessMetres = millimetresToMetres(wallThickness);
  const midribOffset = millimetresToMetres(MIDRIB_OFFSET_MM);

  const resources = createFaceResources(cellSizeMetres, cellDepthMetres, wallThicknessMetres);
  const front = broodComb(frameNumber, 'front');
  const back = broodComb(frameNumber, 'back');

  const group = new Group();
  group.name = 'Comb';

  const frontFace = createFace('front', front, resources, cellSizeMetres);
  frontFace.position.x = midribOffset;
  const backFace = createFace('back', back, resources, cellSizeMetres);
  backFace.position.x = -midribOffset;

  group.add(frontFace, backFace);

  return {
    group,
    dispose(): void {
      // InstancedMesh.dispose() releases the per-instance matrix buffer; the
      // geometries and materials are shared between the two faces, so free
      // them once afterwards.
      group.traverse((child) => {
        if (child instanceof InstancedMesh) {
          child.dispose();
        }
      });
      for (const geometry of resources.geometries.values()) {
        geometry.dispose();
      }
      for (const material of resources.materials.values()) {
        material.dispose();
      }
      resources.geometries.clear();
      resources.materials.clear();
    },
  };
}
