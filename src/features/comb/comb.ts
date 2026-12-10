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
  CELL_CONTENTS,
  combCellSize,
  combRowSpacing,
  type CellContent,
  type Comb,
  type FrameFace,
} from '../../domain/comb';
import { dimensions, millimetresToMetres } from '../../domain/dimensions';

type Rgb = readonly [number, number, number];

/** The wax walls and the shaded floor shared by every cell. */
const WALL_COLOUR: Rgb = [0.93, 0.85, 0.66];
const FLOOR_COLOUR: Rgb = [0.32, 0.24, 0.15];
const WAX_ROUGHNESS = 0.9;

/**
 * The colour of every content, baked into the cell geometry as vertex colours.
 * Capped brood and honey also use theirs for the cap near the opening.
 */
const CONTENT_COLOURS: Record<CellContent, Rgb> = {
  empty: WALL_COLOUR,
  egg: [0.99, 0.97, 0.88],
  youngLarva: [0.98, 0.95, 0.84],
  matureLarva: [0.95, 0.9, 0.72],
  cappedBrood: [0.55, 0.37, 0.21],
  pollenAmber: [0.82, 0.6, 0.15],
  pollenOlive: [0.6, 0.55, 0.2],
  pollenRust: [0.64, 0.32, 0.12],
  nectar: [0.83, 0.56, 0.12],
  honey: [0.86, 0.58, 0.16],
};

/** How glossy each content is; nectar catches the light like a liquid. */
const CONTENT_ROUGHNESS: Record<CellContent, number> = {
  empty: WAX_ROUGHNESS,
  egg: 0.55,
  youngLarva: 0.6,
  matureLarva: 0.65,
  cappedBrood: 0.85,
  pollenAmber: 0.95,
  pollenOlive: 0.95,
  pollenRust: 0.95,
  nectar: 0.25,
  honey: 0.5,
};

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
  colour: Rgb,
): void {
  positions.push(point.x, point.y, point.z);
  normals.push(normal.x, normal.y, normal.z);
  colors.push(colour[0], colour[1], colour[2]);
}

function pushTriangle(
  positions: number[],
  normals: number[],
  colors: number[],
  a: Vector3,
  b: Vector3,
  c: Vector3,
  normal: Vector3,
  colour: Rgb,
): void {
  pushShadedTriangle(positions, normals, colors, a, normal, b, normal, c, normal, colour);
}

/** A triangle whose three corners carry their own normals, giving smooth shading. */
function pushShadedTriangle(
  positions: number[],
  normals: number[],
  colors: number[],
  a: Vector3,
  na: Vector3,
  b: Vector3,
  nb: Vector3,
  c: Vector3,
  nc: Vector3,
  colour: Rgb,
): void {
  pushVertex(positions, normals, colors, a, na, colour);
  pushVertex(positions, normals, colors, b, nb, colour);
  pushVertex(positions, normals, colors, c, nc, colour);
}

/**
 * A low-poly ellipsoid at the bottom of a cell, used for the egg and for each
 * segment of a larva. The polar axis is Y; the radii stretch it into a shape.
 */
function pushEllipsoid(
  positions: number[],
  normals: number[],
  colors: number[],
  centre: Vector3,
  radii: Vector3,
  colour: Rgb,
  rings = 4,
  segments = 8,
): void {
  const stride = segments + 1;
  const points: Vector3[] = [];
  const vertexNormals: Vector3[] = [];

  for (let ring = 0; ring <= rings; ring += 1) {
    const theta = (ring / rings) * Math.PI;
    for (let segment = 0; segment <= segments; segment += 1) {
      const phi = (segment / segments) * Math.PI * 2;
      const ux = Math.sin(theta) * Math.cos(phi);
      const uy = Math.cos(theta);
      const uz = Math.sin(theta) * Math.sin(phi);
      points.push(
        new Vector3(centre.x + ux * radii.x, centre.y + uy * radii.y, centre.z + uz * radii.z),
      );
      vertexNormals.push(new Vector3(ux / radii.x, uy / radii.y, uz / radii.z).normalize());
    }
  }

  for (let ring = 0; ring < rings; ring += 1) {
    for (let segment = 0; segment < segments; segment += 1) {
      const a = ring * stride + segment;
      const b = a + 1;
      const c = a + stride;
      const d = c + 1;
      const pointA = points[a];
      const pointB = points[b];
      const pointC = points[c];
      const pointD = points[d];
      const normalA = vertexNormals[a];
      const normalB = vertexNormals[b];
      const normalC = vertexNormals[c];
      const normalD = vertexNormals[d];
      if (!pointA || !pointB || !pointC || !pointD) continue;
      if (!normalA || !normalB || !normalC || !normalD) continue;
      pushShadedTriangle(
        positions,
        normals,
        colors,
        pointA,
        normalA,
        pointB,
        normalB,
        pointD,
        normalD,
        colour,
      );
      pushShadedTriangle(
        positions,
        normals,
        colors,
        pointA,
        normalA,
        pointD,
        normalD,
        pointC,
        normalC,
        colour,
      );
    }
  }
}

/** A hexagonal mass of pollen or nectar filling the bottom of a cell. */
function pushCellFill(
  positions: number[],
  normals: number[],
  colors: number[],
  radius: number,
  innerScale: number,
  baseX: number,
  topX: number,
  colour: Rgb,
): void {
  const ring: Vector3[] = [];
  const inner = radius * innerScale;
  for (let corner = 0; corner < 6; corner += 1) {
    const angle = Math.PI / 6 + (corner * Math.PI) / 3;
    ring.push(new Vector3(0, inner * Math.sin(angle), inner * Math.cos(angle)));
  }

  for (let corner = 0; corner < 6; corner += 1) {
    const a = ring[corner];
    const b = ring[(corner + 1) % 6];
    if (!a || !b) continue;
    const length = Math.hypot((a.y + b.y) / 2, (a.z + b.z) / 2) || 1;
    const normal = new Vector3(0, (a.y + b.y) / 2 / length, (a.z + b.z) / 2 / length);
    const aBase = new Vector3(baseX, a.y, a.z);
    const bBase = new Vector3(baseX, b.y, b.z);
    const aTop = new Vector3(topX, a.y, a.z);
    const bTop = new Vector3(topX, b.y, b.z);
    pushTriangle(positions, normals, colors, aBase, bBase, bTop, normal, colour);
    pushTriangle(positions, normals, colors, aBase, bTop, aTop, normal, colour);
  }

  const topNormal = new Vector3(1, 0, 0);
  const topCentre = new Vector3(topX, 0, 0);
  for (let corner = 0; corner < 6; corner += 1) {
    const a = ring[corner];
    const b = ring[(corner + 1) % 6];
    if (!a || !b) continue;
    pushTriangle(
      positions,
      normals,
      colors,
      topCentre,
      new Vector3(topX, a.y, a.z),
      new Vector3(topX, b.y, b.z),
      topNormal,
      colour,
    );
  }
}

/** A grub lying on the floor of a cell, drawn as overlapping spheres on an arc. */
function pushLarva(
  positions: number[],
  normals: number[],
  colors: number[],
  spheres: number,
  sphereRadius: number,
  arcRadius: number,
  arc: number,
  colour: Rgb,
): void {
  for (let index = 0; index < spheres; index += 1) {
    const t = spheres === 1 ? 0.5 : index / (spheres - 1);
    const angle = -arc / 2 + t * arc;
    const radius = sphereRadius * (0.7 + 0.3 * Math.sin(Math.PI * t));
    pushEllipsoid(
      positions,
      normals,
      colors,
      new Vector3(radius, Math.sin(angle) * arcRadius, Math.cos(angle) * arcRadius),
      new Vector3(radius, radius, radius),
      colour,
      2,
      6,
    );
  }
}

/**
 * Builds one hexagonal cell cavity as a real 3D shape: six wax walls running
 * from the comb midrib to the opening, a floor at the bottom of the cell and,
 * for capped brood and honey, a cap near the opening. Open cells carry their
 * contents near the floor: an egg, a young or mature larva, pollen or nectar.
 * The cell opens towards +X in the frame's local space (the comb plane is Y/Z,
 * the faces look along ±X). Vertex colours darken the floor so the depth reads
 * at a grazing angle.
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
    const a = ring[corner];
    const b = ring[(corner + 1) % 6];
    if (!a || !b) continue;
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
    const a = ring[corner];
    const b = ring[(corner + 1) % 6];
    if (!a || !b) continue;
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
  const capColour =
    content === 'cappedBrood' || content === 'honey' ? CONTENT_COLOURS[content] : null;
  if (capColour) {
    const capX = Math.max(back, front - wallThickness);
    const capCentre = new Vector3(capX, 0, 0);
    for (let corner = 0; corner < 6; corner += 1) {
      const a = ring[corner];
      const b = ring[(corner + 1) % 6];
      if (!a || !b) continue;
      pushTriangle(
        positions,
        normals,
        colors,
        capCentre,
        new Vector3(capX, a.y, a.z),
        new Vector3(capX, b.y, b.z),
        floorNormal,
        capColour,
      );
    }
  }

  // Open cells show what they hold, lying on the floor in the bottom of the
  // cell (R5.a): eggs, young and mature larvae, pollen or nectar.
  switch (content) {
    case 'egg': {
      const eggRadius = cellSize * 0.11;
      pushEllipsoid(
        positions,
        normals,
        colors,
        new Vector3(eggRadius * 0.5, 0, 0),
        new Vector3(eggRadius * 0.5, eggRadius * 0.7, eggRadius * 1.6),
        CONTENT_COLOURS.egg,
        3,
        8,
      );
      break;
    }
    case 'youngLarva':
      pushLarva(
        positions,
        normals,
        colors,
        4,
        cellSize * 0.075,
        cellSize * 0.22,
        Math.PI * 1.1,
        CONTENT_COLOURS.youngLarva,
      );
      break;
    case 'matureLarva':
      pushLarva(
        positions,
        normals,
        colors,
        6,
        cellSize * 0.11,
        cellSize * 0.28,
        Math.PI * 0.95,
        CONTENT_COLOURS.matureLarva,
      );
      break;
    case 'pollenAmber':
    case 'pollenOlive':
    case 'pollenRust':
      pushCellFill(
        positions,
        normals,
        colors,
        radius,
        0.92,
        back,
        cellDepth * 0.36,
        CONTENT_COLOURS[content],
      );
      break;
    case 'nectar':
      pushCellFill(
        positions,
        normals,
        colors,
        radius,
        0.9,
        back,
        cellDepth * 0.22,
        CONTENT_COLOURS.nectar,
      );
      break;
    default:
      break;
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

  for (const content of CELL_CONTENTS) {
    geometries.set(content, buildCellGeometry(content, cellSize, cellDepth, wallThickness));
    const material = new MeshStandardNodeMaterial();
    // The colours live in the geometry's vertex colours, so one white material
    // can tint an entire kind of content by roughness alone.
    material.color = new Color(0xffffff);
    material.roughness = CONTENT_ROUGHNESS[content] ?? WAX_ROUGHNESS;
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
  for (const content of CELL_CONTENTS) {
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
  const { cellDepth, wallThickness } = dimensions.comb;
  const cellSizeMetres = millimetresToMetres(combCellSize('worker'));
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
