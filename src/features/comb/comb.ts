import {
  BufferGeometry,
  Color,
  DoubleSide,
  Float32BufferAttribute,
  Group,
  InstancedMesh,
  Matrix4,
  Vector3,
  type Object3D,
} from 'three';
import { MeshStandardNodeMaterial } from 'three/webgpu';
import { skipScreenSpaceAO } from '../environment/screen-space-ao';
import {
  broodComb,
  CELL_CONTENTS,
  combCellSize,
  combRowSpacing,
  superComb,
  WAX_AGE,
  type CellContent,
  type Comb,
  type FrameFace,
  type FrameKind,
  type WaxAge,
} from '../../domain/comb';
import { combContentDetail, type CombContentDetail } from '../../domain/comb-detail';
import { dimensions, millimetresToMetres } from '../../domain/dimensions';
import type { QualityTier } from '../../domain/quality';

type Rgb = readonly [number, number, number];

const WAX_ROUGHNESS = 0.9;

/** One stop on the wax-age colour ramp: the wall colour at an age (R7). */
interface WaxStop {
  readonly age: WaxAge;
  readonly wall: Rgb;
}

/** Fresh new comb on the side frames being drawn: near white (R7). */
const NEW_WAX: Rgb = [0.96, 0.94, 0.84];

/**
 * The wax colours along the age scale, from fresh new comb to old brood wax
 * (R7): near-white new comb, light-yellow super comb, amber brood-box wax and
 * the oldest brown brood wax, darkened by cocoons. Linear values like every
 * vertex colour; on screen they read about sRGB (250, 249, 237),
 * (246, 226, 149), (229, 188, 105) and (188, 147, 89). Tune the wax look here and
 * nowhere else.
 */
const WAX_STOPS: readonly WaxStop[] = [
  { age: WAX_AGE.newComb, wall: NEW_WAX },
  { age: WAX_AGE.superComb, wall: [0.92, 0.76, 0.3] },
  { age: WAX_AGE.outerBrood, wall: [0.78, 0.5, 0.14] },
  { age: WAX_AGE.oldBrood, wall: [0.5, 0.29, 0.1] },
];

/** The wall, floor and foundation colours of one age, all in linear space. */
interface WaxPalette {
  readonly wall: Rgb;
  readonly floor: Rgb;
  readonly foundation: Rgb;
}

/**
 * The colour of every content, baked into the cell geometry as vertex colours.
 * Capped brood and honey use theirs for the cap, drone brood for its dome and
 * queen cups for the cup standing proud of the comb face. The wax walls, floor
 * and undrawn foundation instead take their colour from the comb's age, so the
 * entries for `empty` and `undrawnFoundation` only keep the record exhaustive.
 */
const CONTENT_COLOURS: Record<CellContent, Rgb> = {
  empty: NEW_WAX,
  egg: [0.99, 0.97, 0.88],
  youngLarva: [0.98, 0.95, 0.84],
  matureLarva: [0.95, 0.9, 0.72],
  cappedBrood: [0.55, 0.37, 0.21],
  droneBrood: [0.5, 0.34, 0.2],
  queenCup: [0.76, 0.58, 0.32],
  pollenAmber: [0.82, 0.6, 0.15],
  pollenOlive: [0.6, 0.55, 0.2],
  pollenRust: [0.64, 0.32, 0.12],
  nectar: [0.83, 0.56, 0.12],
  honey: [0.86, 0.58, 0.16],
  undrawnFoundation: NEW_WAX,
};

function mix(from: number, to: number, t: number): number {
  return from + (to - from) * t;
}

function mixColour(from: Rgb, to: Rgb, t: number): Rgb {
  return [mix(from[0], to[0], t), mix(from[1], to[1], t), mix(from[2], to[2], t)];
}

/** The wax wall colour for a comb age, interpolated between the ramp stops. */
function waxWallColour(age: WaxAge): Rgb {
  const clamped = Math.min(WAX_AGE.oldBrood, Math.max(WAX_AGE.newComb, age));
  for (let index = 1; index < WAX_STOPS.length; index += 1) {
    const previous = WAX_STOPS[index - 1];
    const next = WAX_STOPS[index];
    if (!previous || !next) continue;
    if (clamped <= next.age) {
      const span = next.age - previous.age;
      const t = span === 0 ? 0 : (clamped - previous.age) / span;
      return mixColour(previous.wall, next.wall, t);
    }
  }
  return WAX_STOPS[WAX_STOPS.length - 1]?.wall ?? NEW_WAX;
}

/**
 * Derives the wax palette from the comb's age: the walls catch the most light,
 * the floor deep in the cell stays dark for depth and the foundation is a
 * slightly smoother sheet of the same wax.
 */
function waxPalette(age: WaxAge): WaxPalette {
  const wall = waxWallColour(age);
  return {
    wall,
    floor: [wall[0] * 0.55, wall[1] * 0.5, wall[2] * 0.45],
    foundation: [wall[0] * 0.97, wall[1] * 0.95, wall[2] * 0.93],
  };
}

/** How glossy each content is; nectar catches the light like a liquid. */
const CONTENT_ROUGHNESS: Record<CellContent, number> = {
  empty: WAX_ROUGHNESS,
  egg: 0.55,
  youngLarva: 0.6,
  matureLarva: 0.65,
  cappedBrood: 0.85,
  droneBrood: 0.8,
  queenCup: 0.75,
  pollenAmber: 0.95,
  pollenOlive: 0.95,
  pollenRust: 0.95,
  nectar: 0.25,
  honey: 0.5,
  undrawnFoundation: 0.72,
};

/** A comb being prepared or ready to hang on a frame, plus its GPU resources. */
export interface CombMesh {
  readonly group: Group;
  /** Builds bounded chunks of one face per call; true once both faces are ready. */
  prepareStep(maxMeshes?: number): boolean;
  /** All instances of the face chosen for the camera are built. */
  readonly firstFaceReady: boolean;
  readonly isOffscreen: boolean;
  /** Submits the meshes outside the camera while preparing a box frame. */
  setPreparationPosition(y: number | null): void;
  /** Submits the second face offscreen while the first face rises into view. */
  setOtherFacePreparationPosition(y: number | null): void;
  /**
   * Draws the face whose cell openings point at the camera, and only the edge
   * cells of the other. Both faces share the same silhouette and sit a millimetre
   * apart on either side of the midrib, so the shadow barely changes while the
   * renderer draws about half the cells. While the other face is parked offscreen, both stay
   * submitted so its buffers are uploaded before it can be shown (R16).
   */
  updateFacing(cameraPosition: Vector3): void;
  /**
   * Hangs an object on one comb face, so it moves with that face and shows only
   * while the face is drawn in full: the worker bees of the face live here. The
   * caller owns the object's GPU resources.
   */
  attachToFace(face: FrameFace, object: Object3D): void;
  /** Hides everything attached to both faces, or lets it follow its face again. */
  setAttachmentsShown(shown: boolean): void;
  dispose(): void;
}

/** Scratch vectors so updating the facing allocates nothing per frame. */
const facingNormal = new Vector3();
const facingWorldPosition = new Vector3();
const facingTowardCamera = new Vector3();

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

/** A flat hexagon facing +X, from four triangles so it needs no centre vertex. */
function pushHexagon(
  positions: number[],
  normals: number[],
  colors: number[],
  ring: readonly Vector3[],
  x: number,
  colour: Rgb,
): void {
  const normal = new Vector3(1, 0, 0);
  const corners = ring.map((corner) => new Vector3(x, corner.y, corner.z));
  const first = corners[0];
  for (let corner = 1; corner < corners.length - 1; corner += 1) {
    const b = corners[corner];
    const c = corners[corner + 1];
    if (!first || !b || !c) continue;
    pushTriangle(positions, normals, colors, first, b, c, normal, colour);
  }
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

  pushHexagon(positions, normals, colors, ring, topX, colour);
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
  rings: number,
  segments: number,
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
      rings,
      segments,
    );
  }
}

/** A raised, flat capping over a worker brood or honey cell. */
function pushFlatCap(
  positions: number[],
  normals: number[],
  colors: number[],
  ring: readonly Vector3[],
  baseX: number,
  height: number,
  colour: Rgb,
): void {
  const topX = baseX + height;

  for (let corner = 0; corner < 6; corner += 1) {
    const a = ring[corner];
    const b = ring[(corner + 1) % 6];
    if (!a || !b) continue;
    const midpointY = (a.y + b.y) / 2;
    const midpointZ = (a.z + b.z) / 2;
    const length = Math.hypot(midpointY, midpointZ) || 1;
    const normal = new Vector3(0, midpointY / length, midpointZ / length);

    const aBase = new Vector3(baseX, a.y, a.z);
    const bBase = new Vector3(baseX, b.y, b.z);
    const aTop = new Vector3(topX, a.y, a.z);
    const bTop = new Vector3(topX, b.y, b.z);
    pushTriangle(positions, normals, colors, aBase, bBase, bTop, normal, colour);
    pushTriangle(positions, normals, colors, aBase, bTop, aTop, normal, colour);
  }

  pushHexagon(positions, normals, colors, ring, topX, colour);
}

/** A rounded, domed capping over a drone brood cell. */
function pushDomedCap(
  positions: number[],
  normals: number[],
  colors: number[],
  ring: readonly Vector3[],
  baseX: number,
  height: number,
  colour: Rgb,
  levels: number,
): void {
  let previous = ring.map((corner) => ({ point: new Vector3(baseX, corner.y, corner.z), t: 0 }));

  for (let level = 1; level < levels; level += 1) {
    const t = level / levels;
    const angle = (t * Math.PI) / 2;
    const x = baseX + height * Math.sin(angle);
    const scale = Math.cos(angle);
    const next = ring.map((corner) => ({
      point: new Vector3(x, corner.y * scale, corner.z * scale),
      t,
    }));

    for (let corner = 0; corner < 6; corner += 1) {
      const a = previous[corner];
      const b = previous[(corner + 1) % 6];
      const c = next[corner];
      const d = next[(corner + 1) % 6];
      if (!a || !b || !c || !d) continue;
      const aNormal = capNormalAt(a.point, a.t);
      const bNormal = capNormalAt(b.point, b.t);
      const cNormal = capNormalAt(c.point, c.t);
      const dNormal = capNormalAt(d.point, d.t);
      pushShadedTriangle(
        positions,
        normals,
        colors,
        a.point,
        aNormal,
        b.point,
        bNormal,
        d.point,
        dNormal,
        colour,
      );
      pushShadedTriangle(
        positions,
        normals,
        colors,
        a.point,
        aNormal,
        d.point,
        dNormal,
        c.point,
        cNormal,
        colour,
      );
    }

    previous = next;
  }

  const apex = new Vector3(baseX + height, 0, 0);
  const apexNormal = new Vector3(1, 0, 0);
  for (let corner = 0; corner < 6; corner += 1) {
    const a = previous[corner];
    const b = previous[(corner + 1) % 6];
    if (!a || !b) continue;
    pushShadedTriangle(
      positions,
      normals,
      colors,
      a.point,
      capNormalAt(a.point, a.t),
      b.point,
      capNormalAt(b.point, b.t),
      apex,
      apexNormal,
      colour,
    );
  }
}

/** The smooth normal of a domed cap at a ring corner, blending to the apex. */
function capNormalAt(point: Vector3, t: number): Vector3 {
  const radial = new Vector3(0, point.y, point.z);
  if (radial.lengthSq() === 0) {
    return new Vector3(1, 0, 0);
  }
  radial.normalize();
  return radial
    .multiplyScalar(1 - t)
    .add(new Vector3(1, 0, 0).multiplyScalar(t))
    .normalize();
}

/**
 * An empty queen cup: the cell walls continue into a wax cup that stands proud
 * of the comb face and tilts down over the lower edge (R2.c).
 */
function pushQueenCup(
  positions: number[],
  normals: number[],
  colors: number[],
  ring: readonly Vector3[],
  baseX: number,
  cellSize: number,
  width: number,
  depth: number,
  colour: Rgb,
  levels: number,
): void {
  // The cup starts at the cell opening and flares out to the queen-cup width.
  const widthScale = Math.max(1, width / cellSize);
  const hang = width * 0.3;
  let previous = ring.map((corner) => new Vector3(baseX, corner.y, corner.z));

  for (let level = 1; level <= levels; level += 1) {
    const u = level / levels;
    const x = baseX + depth * u;
    const scale = 1 + (widthScale - 1) * Math.sin((Math.PI / 2) * u);
    const drop = -hang * u;
    const next = ring.map((corner) => new Vector3(x, corner.y * scale + drop, corner.z * scale));

    for (let corner = 0; corner < 6; corner += 1) {
      const a = previous[corner];
      const b = previous[(corner + 1) % 6];
      const c = next[corner];
      const d = next[(corner + 1) % 6];
      if (!a || !b || !c || !d) continue;
      const midpointY = (a.y + b.y + c.y + d.y) / 4;
      const midpointZ = (a.z + b.z + c.z + d.z) / 4;
      const length = Math.hypot(midpointY, midpointZ) || 1;
      const normal = new Vector3(0, midpointY / length, midpointZ / length);
      pushTriangle(positions, normals, colors, a, b, d, normal, colour);
      pushTriangle(positions, normals, colors, a, d, c, normal, colour);
    }

    previous = next;
  }
}

/** A smooth, flat sheet of undrawn foundation at the comb midrib. */
function pushFoundation(
  positions: number[],
  normals: number[],
  colors: number[],
  cellSize: number,
  colour: Rgb,
): void {
  const radius = cellSize / Math.sqrt(3);
  const ring: Vector3[] = [];
  for (let corner = 0; corner < 6; corner += 1) {
    const angle = Math.PI / 6 + (corner * Math.PI) / 3;
    ring.push(new Vector3(0, radius * Math.sin(angle), radius * Math.cos(angle)));
  }
  pushHexagon(positions, normals, colors, ring, 0, colour);
}

/** The measures a single cell cavity is built from, all in metres. */
interface CellShape {
  cellSize: number;
  droneCellSize: number;
  cellDepth: number;
  wallThickness: number;
  cappingHeight: number;
  droneCappingHeight: number;
  queenCupWidth: number;
  queenCupDepth: number;
}

/**
 * Builds one hexagonal cell cavity as a real 3D shape: six wax walls running
 * from the comb midrib to the opening, a floor at the bottom of the cell and,
 * for capped brood and honey, a raised flat cap near the opening, while drone
 * brood gets a rounded, domed cap. Open cells carry their contents near the
 * floor: an egg, a young or mature larva, pollen or nectar. Empty queen cups
 * are small round cups and undrawn foundation is a smooth flat sheet. The cell
 * opens towards +X in the frame's local space (the comb plane is Y/Z, the faces
 * look along ±X). Vertex colours darken the floor so the depth reads at a
 * grazing angle.
 */
function buildCellGeometry(
  content: CellContent,
  shape: CellShape,
  wax: WaxPalette,
  detail: CombContentDetail,
): BufferGeometry {
  const positions: number[] = [];
  const normals: number[] = [];
  const colors: number[] = [];

  const cellSize = content === 'droneBrood' ? shape.droneCellSize : shape.cellSize;
  const radius = cellSize / Math.sqrt(3);
  const back = 0;
  const front = shape.cellDepth;

  const ring: Vector3[] = [];
  for (let corner = 0; corner < 6; corner += 1) {
    const angle = Math.PI / 6 + (corner * Math.PI) / 3;
    ring.push(new Vector3(0, radius * Math.sin(angle), radius * Math.cos(angle)));
  }

  // Undrawn foundation is a smooth sheet, not a cavity (R2.b).
  if (content === 'undrawnFoundation') {
    pushFoundation(positions, normals, colors, cellSize, wax.foundation);
    return finishGeometry(positions, normals, colors);
  }

  // Six wax walls, each a quad from the back ring to the front ring.
  for (let corner = 0; corner < 6; corner += 1) {
    const a = ring[corner];
    const b = ring[(corner + 1) % 6];
    if (!a || !b) continue;
    const midpointY = (a.y + b.y) / 2;
    const midpointZ = (a.z + b.z) / 2;
    const length = Math.hypot(midpointY, midpointZ) || 1;
    // The wall is seen from inside the cell, so it faces the cell's axis.
    const normal = new Vector3(0, -midpointY / length, -midpointZ / length);

    const aBack = new Vector3(back, a.y, a.z);
    const bBack = new Vector3(back, b.y, b.z);
    const aFront = new Vector3(front, a.y, a.z);
    const bFront = new Vector3(front, b.y, b.z);

    pushTriangle(positions, normals, colors, aBack, bBack, bFront, normal, wax.wall);
    pushTriangle(positions, normals, colors, aBack, bFront, aFront, normal, wax.wall);
  }

  // The floor of the cell, seen at the bottom when looking into the opening.
  pushHexagon(positions, normals, colors, ring, back, wax.floor);

  // An empty queen cup continues the cell into a cup that stands proud of the
  // comb face and tilts down over the lower edge (R2.c).
  if (content === 'queenCup') {
    pushQueenCup(
      positions,
      normals,
      colors,
      ring,
      front,
      cellSize,
      shape.queenCupWidth,
      shape.queenCupDepth,
      CONTENT_COLOURS.queenCup,
      detail.queenCupLevels,
    );
  }

  // Capped worker brood and honey close the cell with a raised flat cap,
  // drone brood with a rounded dome (R5.a).
  const capBaseX = Math.max(back, front - shape.wallThickness);
  if (content === 'cappedBrood' || content === 'honey') {
    pushFlatCap(
      positions,
      normals,
      colors,
      ring,
      capBaseX,
      shape.cappingHeight,
      CONTENT_COLOURS[content],
    );
  } else if (content === 'droneBrood') {
    pushDomedCap(
      positions,
      normals,
      colors,
      ring,
      capBaseX,
      shape.droneCappingHeight,
      CONTENT_COLOURS.droneBrood,
      detail.droneCapLevels,
    );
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
        detail.eggRings,
        detail.eggSegments,
      );
      break;
    }
    case 'youngLarva':
      pushLarva(
        positions,
        normals,
        colors,
        detail.youngLarvaSpheres,
        cellSize * 0.075,
        cellSize * 0.22,
        Math.PI * 1.1,
        CONTENT_COLOURS.youngLarva,
        detail.larvaRings,
        detail.larvaSegments,
      );
      break;
    case 'matureLarva':
      pushLarva(
        positions,
        normals,
        colors,
        detail.matureLarvaSpheres,
        cellSize * 0.11,
        cellSize * 0.28,
        Math.PI * 0.95,
        CONTENT_COLOURS.matureLarva,
        detail.larvaRings,
        detail.larvaSegments,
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
        shape.cellDepth * 0.36,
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
        shape.cellDepth * 0.22,
        CONTENT_COLOURS.nectar,
      );
      break;
    default:
      break;
  }

  return finishGeometry(positions, normals, colors);
}

/**
 * Winds every triangle so its front face looks the way its normals point.
 * The renderer decides which side of a double-sided triangle faces the camera
 * from the winding and flips the normal on the back side, so a triangle wound
 * against its normals is lit as if it faced away from the light: the comb then
 * shows only the sky and grass fill light, dull and greenish.
 */
function windAlongNormals(positions: number[], normals: number[], colors: number[]): void {
  const corner = (values: number[], index: number): Vector3 =>
    new Vector3(values[index] ?? 0, values[index + 1] ?? 0, values[index + 2] ?? 0);

  for (let start = 0; start + 9 <= positions.length; start += 9) {
    const a = corner(positions, start);
    const winding = corner(positions, start + 3)
      .sub(a)
      .cross(corner(positions, start + 6).sub(a));
    const normal = corner(normals, start)
      .add(corner(normals, start + 3))
      .add(corner(normals, start + 6));
    if (winding.dot(normal) >= 0) {
      continue;
    }
    // Swap the second and third corners in every attribute.
    for (const values of [positions, normals, colors]) {
      for (let axis = 0; axis < 3; axis += 1) {
        const second = start + 3 + axis;
        const third = start + 6 + axis;
        const swap = values[second] ?? 0;
        values[second] = values[third] ?? 0;
        values[third] = swap;
      }
    }
  }
}

/** Values this close are the same vertex: a nanometre, far below any cell detail. */
const VERTEX_PRECISION = 1e9;

/**
 * Turns the triangle list into an indexed geometry: corners with the same
 * position, normal and colour become one vertex, and triangles that collapse to
 * a line, like those at the poles of an egg, are dropped. The picture is the
 * same, but a comb face has thousands of cells and the GPU shades every vertex
 * of each one, twice with shadows, so fewer vertices matter on a phone (R16).
 */
function finishGeometry(positions: number[], normals: number[], colors: number[]): BufferGeometry {
  windAlongNormals(positions, normals, colors);

  const attributes = [positions, normals, colors];
  const merged: number[][] = attributes.map(() => []);
  const known = new Map<string, number>();
  const corners: number[] = [];
  for (let start = 0; start < positions.length; start += 3) {
    const vertex = attributes.map((values) => values.slice(start, start + 3));
    const key = vertex
      .flat()
      .map((value) => Math.round(value * VERTEX_PRECISION))
      .join();
    let index = known.get(key);
    if (index === undefined) {
      index = known.size;
      known.set(key, index);
      vertex.forEach((values, attribute) => merged[attribute]?.push(...values));
    }
    corners.push(index);
  }

  const indices: number[] = [];
  for (let start = 0; start < corners.length; start += 3) {
    const [a = 0, b = 0, c = 0] = corners.slice(start, start + 3);
    if (a !== b && b !== c && c !== a) {
      indices.push(a, b, c);
    }
  }

  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new Float32BufferAttribute(merged[0] ?? [], 3));
  geometry.setAttribute('normal', new Float32BufferAttribute(merged[1] ?? [], 3));
  geometry.setAttribute('color', new Float32BufferAttribute(merged[2] ?? [], 3));
  geometry.setIndex(indices);
  return geometry;
}

/** How far apart the two cell layers of a comb sit on either side of its midrib. */
const MIDRIB_OFFSET_MM = dimensions.comb.midribThickness / 2;

interface FaceResources {
  readonly geometries: Map<CellContent, BufferGeometry>;
}

/** Limit first-time render objects and matrix uploads independently of content diversity. */
const MAX_INSTANCES_PER_MESH = 800;
const MAX_MESHES_PER_DRAW = 2;
const MAX_INSTANCES_PER_DRAW = MAX_INSTANCES_PER_MESH * MAX_MESHES_PER_DRAW;
/** Park GPU warm-up meshes outside the camera and shadow frusta. */
export const COMB_OFFSCREEN_Y = -50;

type BuildStep = 'work' | 'face' | { readonly instances: number };

/**
 * One material per content kind, shared by every comb in the scene. The shader
 * depends only on the content's roughness and vertex colours, never on the
 * frame, so building a second comb step reuses the same programs instead of
 * compiling new ones. They live for the whole session: disposing a comb must
 * never free a material another comb is still drawing with.
 */
const SHARED_MATERIALS = new Map<CellContent, MeshStandardNodeMaterial>();

function sharedMaterial(content: CellContent): MeshStandardNodeMaterial {
  const existing = SHARED_MATERIALS.get(content);
  if (existing) {
    return existing;
  }

  const material = new MeshStandardNodeMaterial();
  // The colours live in the geometry's vertex colours, so one white material
  // can tint an entire kind of content by roughness alone.
  material.color = new Color(0xffffff);
  material.roughness = CONTENT_ROUGHNESS[content];
  material.metalness = 0;
  material.side = DoubleSide;
  material.vertexColors = true;
  skipScreenSpaceAO(material);
  SHARED_MATERIALS.set(content, material);
  return material;
}

/** Places one comb face's instanced cells in the frame's local Y/Z plane. */
function* populateFace(
  face: FrameFace,
  comb: Comb,
  resources: FaceResources,
  cellSize: number,
  group: Group,
  onBucketed: (meshCount: number) => void,
): Generator<BuildStep> {
  const { columns, rows, cells } = comb;

  // Group the instances by content so each kind is one draw call (ADR 0005).
  const buckets = new Map<CellContent, { edge: number[]; inner: number[] }>();
  for (const content of CELL_CONTENTS) {
    buckets.set(content, { edge: [], inner: [] });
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
        const onEdge = row === 0 || row === rows - 1 || column === 0 || column === columns - 1;
        (onEdge ? bucket.edge : bucket.inner).push(y, z);
      }
    }
  }
  onBucketed(
    [...buckets.values()].reduce(
      (total, { edge, inner }) =>
        total + Math.ceil((edge.length + inner.length) / 2 / MAX_INSTANCES_PER_MESH),
      0,
    ),
  );
  yield 'work';

  const matrix = new Matrix4();
  for (const [content, { edge, inner }] of buckets) {
    // Edge cells come first, so a face can draw only those by lowering `count`.
    const placements = [...edge, ...inner];
    const edgeCount = edge.length / 2;
    const count = placements.length / 2;
    if (count === 0) {
      continue;
    }
    const geometry = resources.geometries.get(content);
    if (!geometry) {
      continue;
    }

    for (let start = 0; start < count; start += MAX_INSTANCES_PER_MESH) {
      const batch = Math.min(MAX_INSTANCES_PER_MESH, count - start);
      const mesh = new InstancedMesh(geometry, sharedMaterial(content), batch);
      mesh.name = `Comb_${content}_${face}`;
      // Picking reads the content through the instance's bucket (R15).
      mesh.userData.cellContent = content;
      mesh.userData.cellCount = batch;
      mesh.userData.edgeCellCount = Math.min(batch, Math.max(0, edgeCount - start));
      mesh.castShadow = true;
      mesh.receiveShadow = true;

      for (let index = 0; index < batch; index += 1) {
        matrix.makeTranslation(
          0,
          placements[(start + index) * 2] ?? 0,
          placements[(start + index) * 2 + 1] ?? 0,
        );
        mesh.setMatrixAt(index, matrix);
      }
      mesh.instanceMatrix.needsUpdate = true;
      // A turn must not pay to compute the bounds of its previously hidden face.
      mesh.computeBoundingSphere();
      group.add(mesh);
      yield { instances: batch };
    }
  }
}

/**
 * Draws every cell of a face, or only those along its edge. The face turned
 * away from the camera keeps its edge, because the thickness of the comb shows
 * through the gap under the top bar when a frame is seen from above.
 */
function showCells(face: Group, cells: 'all' | 'edge'): void {
  for (const mesh of face.children) {
    if (!(mesh instanceof InstancedMesh)) continue;
    const { cellCount, edgeCellCount } = mesh.userData as {
      cellCount: number;
      edgeCellCount: number;
    };
    mesh.count = cells === 'all' ? cellCount : edgeCellCount;
    mesh.visible = mesh.count > 0;
  }
}

/**
 * Lets the renderer skip out-of-view cells, or submits them regardless. Attached
 * objects keep their own setting: the bees move in the shader, out of the
 * bounds the renderer knows, so they must never be culled.
 */
function setCulled(root: Object3D, culled: boolean): void {
  root.traverse((child) => {
    if (child instanceof InstancedMesh && child.userData.cellContent !== undefined) {
      child.frustumCulled = culled;
    }
  });
}

/**
 * Builds both faces of a brood frame's comb, numbered from the left of the
 * entrance, as instanced 3D hexagonal cells (R5, ADR 0005). Contents come from
 * the pure spring colony in the domain (ADR 0004), never from the renderer.
 * The returned group is centred on the comb and sits in the frame's local
 * space, ready to be hung under the top bar.
 *
 * The tier only coarsens the contents and cappings (R6): the hexagonal walls
 * and floors that give the cells their depth are built on every tier, so a
 * held frame keeps real 3D cells at Minimum on the WebGL 2 fallback.
 */
export function createComb(frameNumber: number, tier: QualityTier = 'high'): CombMesh {
  return completeComb('brood', frameNumber, tier);
}

/**
 * Builds both faces of a super frame's comb, numbered from the left of the
 * entrance, as instanced 3D hexagonal cells. Super combs are drawn and mostly
 * empty, with fresh nectar in the central frames and a little capped honey at
 * the top, never brood (R3, ADR 0004, ADR 0005). The tier coarsens the cell
 * contents as it does for a brood comb (R6).
 */
export function createSuperComb(frameNumber: number, tier: QualityTier = 'high'): CombMesh {
  return completeComb('super', frameNumber, tier);
}

function completeComb(kind: FrameKind, frameNumber: number, tier: QualityTier): CombMesh {
  const comb = createIncrementalComb(kind, frameNumber, tier);
  while (!comb.prepareStep()) {
    /* Synchronous use for warm-up and callers needing a complete comb. */
  }
  return comb;
}

/** Prepare a face before the lift and the other during it, without blocking the tap handler. */
export function createIncrementalComb(
  kind: FrameKind,
  frameNumber: number,
  tier: QualityTier,
  firstFace: FrameFace = 'front',
): CombMesh {
  const combDimensions = dimensions.comb;
  const shape: CellShape = {
    cellSize: millimetresToMetres(combCellSize('worker')),
    droneCellSize: millimetresToMetres(combCellSize('drone')),
    cellDepth: millimetresToMetres(combDimensions.cellDepth),
    wallThickness: millimetresToMetres(combDimensions.wallThickness),
    cappingHeight: millimetresToMetres(combDimensions.cappingHeight),
    droneCappingHeight: millimetresToMetres(combDimensions.droneCappingHeight),
    queenCupWidth: millimetresToMetres(combDimensions.queenCupWidth),
    queenCupDepth: millimetresToMetres(combDimensions.queenCupDepth),
  };
  const midribOffset = millimetresToMetres(MIDRIB_OFFSET_MM);

  const resources: FaceResources = { geometries: new Map() };

  const group = new Group();
  group.name = 'Comb';

  const frontFace = new Group();
  frontFace.name = 'Comb_front';
  frontFace.position.x = midribOffset;
  const backFace = new Group();
  backFace.name = 'Comb_back';
  backFace.position.x = -midribOffset;
  // The back face mirrors the front across the comb's midrib.
  backFace.rotation.y = Math.PI;

  group.add(frontFace, backFace);
  let expectedFirstMeshes = Number.POSITIVE_INFINITY;
  const firstGroup = firstFace === 'front' ? frontFace : backFace;
  const otherGroup = firstFace === 'front' ? backFace : frontFace;

  function* build(): Generator<BuildStep> {
    const generate = kind === 'super' ? superComb : broodComb;
    const front = generate(frameNumber, 'front');
    const back = generate(frameNumber, 'back');
    yield 'work';
    // Both faces share the frame's wax, derived from colony state (ADR 0004).
    const wax = waxPalette(front.waxAge);
    const detail = combContentDetail(tier);
    const present = new Set([...front.cells, ...back.cells]);
    for (const content of CELL_CONTENTS) {
      if (present.has(content)) {
        resources.geometries.set(content, buildCellGeometry(content, shape, wax, detail));
      }
    }
    yield 'work';
    const firstComb = firstFace === 'front' ? front : back;
    const otherFace = firstFace === 'front' ? 'back' : 'front';
    const otherComb = firstFace === 'front' ? back : front;
    yield* populateFace(firstFace, firstComb, resources, shape.cellSize, firstGroup, (count) => {
      expectedFirstMeshes = count;
    });
    yield 'face'; // Never start the second face in the same draw as the first.
    yield* populateFace(otherFace, otherComb, resources, shape.cellSize, otherGroup, () => {});
  }
  const steps = build();
  let prepared = false;
  let disposed = false;
  let normalY = group.position.y;
  let offscreenY: number | null = null;
  let otherOffscreenY: number | null = null;
  const attachments: Record<FrameFace, Object3D[]> = { front: [], back: [] };
  let attachmentsShown = true;

  function showAttachments(face: FrameFace, visible: boolean): void {
    for (const object of attachments[face]) {
      object.visible = visible && attachmentsShown;
    }
  }

  const firstFaceReady = (): boolean =>
    firstGroup.children.length - attachments[firstFace].length === expectedFirstMeshes;

  return {
    group,

    get firstFaceReady(): boolean {
      return firstFaceReady();
    },

    get isOffscreen(): boolean {
      return offscreenY !== null;
    },

    prepareStep(maxMeshes = MAX_MESHES_PER_DRAW): boolean {
      if (!prepared && !disposed) {
        let meshesAdded = 0;
        let instancesAdded = 0;
        while (
          meshesAdded < maxMeshes &&
          instancesAdded <= MAX_INSTANCES_PER_DRAW - MAX_INSTANCES_PER_MESH &&
          !prepared
        ) {
          const next = steps.next();
          prepared = next.done === true;
          if (next.value && typeof next.value === 'object') {
            meshesAdded += 1;
            instancesAdded += next.value.instances;
          }
          if (next.value === 'work' || next.value === 'face') break;
        }
        if (offscreenY !== null || otherOffscreenY !== null) {
          setCulled(firstGroup, offscreenY === null);
          setCulled(otherGroup, offscreenY === null && otherOffscreenY === null);
        }
      }
      return prepared;
    },

    setPreparationPosition(y: number | null): void {
      if (y !== null && offscreenY === null) normalY = group.position.y;
      offscreenY = y;
      group.position.y = y ?? normalY;
      setCulled(group, y === null);
    },

    setOtherFacePreparationPosition(y: number | null): void {
      if (otherOffscreenY === y) return;
      otherOffscreenY = y;
      otherGroup.position.y = y ?? 0;
      setCulled(otherGroup, y === null);
    },

    updateFacing(cameraPosition: Vector3): void {
      if (otherOffscreenY !== null) {
        showCells(firstGroup, 'all');
        showCells(otherGroup, 'all');
        return;
      }
      // getWorldPosition refreshes the world matrix chain up to the front face,
      // which the animation may have just moved through its pivot.
      frontFace.getWorldPosition(facingWorldPosition);
      facingNormal.set(1, 0, 0).transformDirection(frontFace.matrixWorld);
      const frontTowardCamera =
        facingTowardCamera.subVectors(cameraPosition, facingWorldPosition).dot(facingNormal) >= 0;
      showCells(frontFace, frontTowardCamera ? 'all' : 'edge');
      showCells(backFace, frontTowardCamera ? 'edge' : 'all');
      showAttachments('front', frontTowardCamera);
      showAttachments('back', !frontTowardCamera);
    },

    attachToFace(face: FrameFace, object: Object3D): void {
      attachments[face].push(object);
      object.visible = attachmentsShown;
      (face === 'front' ? frontFace : backFace).add(object);
    },

    setAttachmentsShown(shown: boolean): void {
      attachmentsShown = shown;
      showAttachments('front', shown);
      showAttachments('back', shown);
    },

    dispose(): void {
      disposed = true;
      steps.return(undefined);
      // InstancedMesh.dispose() releases the per-instance matrix buffer; this
      // comb's geometries are its own (they bake its wax colour) so free them
      // too. The materials are shared with every other comb, so they stay.
      // Attached objects belong to their caller, which disposes them.
      for (const child of [...frontFace.children, ...backFace.children]) {
        if (child instanceof InstancedMesh) {
          child.dispose();
        }
      }
      for (const geometry of resources.geometries.values()) {
        geometry.dispose();
      }
      resources.geometries.clear();
    },
  };
}
