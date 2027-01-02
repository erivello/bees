import {
  BufferGeometry,
  Color,
  DynamicDrawUsage,
  Float32BufferAttribute,
  DoubleSide,
  Group,
  InstancedMesh,
  InstancedBufferAttribute,
  Matrix4,
  Mesh,
  Quaternion,
  Vector3,
  type Material,
} from 'three';
import { MeshStandardNodeMaterial, type Node } from 'three/webgpu';
import {
  attribute,
  Fn,
  materialColor,
  max,
  mix,
  normalLocal,
  positionGeometry,
  positionLocal,
  positionPrevious,
  referenceAttribute,
  sin,
  cos,
  sign,
  step,
  uniform,
  vec3,
  vec2,
  vec4,
} from 'three/tsl';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { loadModel } from '../../core/assets';
import { skipRaycast } from '../../core/pick';
import type { BeeType } from '../../domain/bee-body';
import { SWARM_TYPES, type BeePlacement } from '../../domain/bees';
import { combFaceSize, type FrameFace, type FrameKind } from '../../domain/comb';
import { dimensions, millimetresToMetres, type HiveDimensions } from '../../domain/dimensions';
import {
  QUEEN_BIRTH_YEAR,
  queenMarkColour,
  type CourtPose,
  type QueenCourt,
  type QueenMarkColour,
} from '../../domain/queen';
import {
  DRONE_BEE_MATERIALS,
  DRONE_BEE_MODEL_FILE,
  DRONE_BEE_NODES,
  QUEEN_BEE_MATERIALS,
  QUEEN_BEE_MODEL_FILE,
  QUEEN_BEE_NODES,
  WORKER_BEE_MATERIALS,
  WORKER_BEE_MODEL_FILE,
  WORKER_BEE_NODES,
} from '../../domain/model-contract';
import { skipScreenSpaceAO } from '../environment/screen-space-ao';

/** Animation tuning: gait phase, oscillations per second and distances in metres. */
const GAIT_PHASE_PER_ROUTE_RADIAN = 12;
const GAIT_PHASE_PER_BODY_METRE = 650;
const GAIT_LIFT = 0.00055;
const GAIT_STEP = 0.00055;
const WING_FREQUENCY = 23;
const WING_LIFT = 0.00035;
const ANTENNA_FREQUENCY = 7;
const ANTENNA_SWAY = 0.00065;
const WALK_RADIUS_THRESHOLD_METRES = 0.0001;
const MAX_CLOCK_STEP_SECONDS = 0.05;
/** For the queen and her court, whose walk is not a circle: gait phase per metre walked. */
const GAIT_PHASE_PER_METRE = 1200;
/** Metres per second at which the steps of the queen and her court reach full size. */
const FULL_STEP_SPEED = 0.002;
const PART = { body: 0, legs: 1, antennae: 2, wings: 3, mark: 4 } as const;

/** The marking paints (SPEC §5.1); the texture under them is white. */
const MARK_PAINTS: Record<QueenMarkColour, string> = {
  white: '#f2f0e8',
  yellow: '#f2c414',
  red: '#cf2a22',
  green: '#1f9a48',
  blue: '#2f86ff',
};

/** Time advances only for visible frames, without catching up after a pause. */
export interface BeeClock {
  readonly current: number;
  readonly previous: number;
  advance(deltaSeconds: number): void;
  pause(): void;
}

export function createBeeClock(): BeeClock {
  let current = 0;
  let previous = 0;
  let running = false;
  return {
    get current() {
      return current;
    },
    get previous() {
      return previous;
    },
    advance(deltaSeconds: number): void {
      previous = current;
      if (running) current += Math.min(Math.max(deltaSeconds, 0), MAX_CLOCK_STEP_SECONDS);
      running = true;
    },
    pause(): void {
      running = false;
    },
  };
}

/** The same in-plane rotation for a bee's body and its lighting normals. */
function turnInPlane(
  y: Node<'float'>,
  z: Node<'float'>,
  cosine: Node<'float'>,
  sine: Node<'float'>,
) {
  return vec2(cosine.mul(y).sub(sine.mul(z)), sine.mul(y).add(cosine.mul(z)));
}

/** The file, nodes and materials each kind of bee is loaded from. */
const BEE_CONTRACTS = {
  worker: {
    file: WORKER_BEE_MODEL_FILE,
    nodes: WORKER_BEE_NODES,
    materials: WORKER_BEE_MATERIALS,
  },
  drone: {
    file: DRONE_BEE_MODEL_FILE,
    nodes: DRONE_BEE_NODES,
    materials: DRONE_BEE_MATERIALS,
  },
  queen: {
    file: QUEEN_BEE_MODEL_FILE,
    nodes: QUEEN_BEE_NODES,
    materials: QUEEN_BEE_MATERIALS,
  },
} as const;
type BeeContract = (typeof BEE_CONTRACTS)[BeeType];

/** All the parts of one kind of bee that share a material, as one geometry. */
export interface BeePart {
  readonly geometry: BufferGeometry;
  readonly material: Material;
}

/**
 * The loaded bees, one part per material for each kind. Every part is drawn with
 * one InstancedMesh per comb face, never as one mesh per bee (ADR 0005).
 */
export interface BeeModels {
  readonly parts: Readonly<Record<BeeType, readonly BeePart[]>>;
  /** The time of the shared clock, which also poses the queen and her court. */
  readonly seconds: number;
  /** Advances the shared shader clock only by visible, bounded frame time. */
  advance(seconds: number): void;
  pause(): void;
}

/**
 * Loads the GLB of every kind of bee and merges its nodes by material, in the
 * bee's own space, with the feet at the origin and the body facing +Z: the nodes stay
 * separate in the file, but a face of bees costs one draw call per material.
 * The parts are shared by every swarm for the whole session, so disposing a
 * swarm must not free them.
 */
export async function loadBeeModels(): Promise<BeeModels> {
  const [worker, drone, queen] = await Promise.all([
    loadModel(BEE_CONTRACTS.worker.file),
    loadModel(BEE_CONTRACTS.drone.file),
    loadModel(BEE_CONTRACTS.queen.file),
  ]);
  return createBeeModels({ worker, drone, queen });
}

/** Prepares the loaded bees; they all move by one clock and one shader. */
export function createBeeModels(models: Readonly<Record<BeeType, Group>>): BeeModels {
  const animation = createBeeAnimation();
  const queen = mergeBeeParts(models.queen, BEE_CONTRACTS.queen, animation.vertexMotion);
  paintMark(queen);
  return {
    parts: {
      worker: mergeBeeParts(models.worker, BEE_CONTRACTS.worker, animation.vertexMotion),
      drone: mergeBeeParts(models.drone, BEE_CONTRACTS.drone, animation.vertexMotion),
      queen,
    },
    get seconds() {
      return animation.seconds;
    },
    advance: animation.advance,
    pause: animation.pause,
  };
}

/**
 * Paints the queen's mark in the colour of her year of birth, which is colony
 * data: the model only says where the dot is. Everything else keeps its texture,
 * so the mark costs no draw call of its own.
 */
function paintMark(parts: readonly BeePart[]): void {
  const paint = uniform(new Color(MARK_PAINTS[queenMarkColour(QUEEN_BIRTH_YEAR)]));
  const marked = step(PART.mark - 0.5, attribute('beePart', 'float'));
  for (const { material } of parts) {
    if (material.name === QUEEN_BEE_MATERIALS.body) {
      (material as MeshStandardNodeMaterial).colorNode = vec3(materialColor).mul(
        mix(vec3(1), paint, marked),
      );
    }
  }
}

/** Merges the nodes of a loaded bee by material, in the contract's order. */
function mergeBeeParts(
  model: Group,
  { file, nodes, materials }: BeeContract,
  vertexMotion: Node<'vec3'>,
): readonly BeePart[] {
  const root = model.getObjectByName(nodes.root);
  if (!root) {
    throw new Error(`Model ${file} has no "${nodes.root}" node.`);
  }

  model.updateMatrixWorld(true);
  const rootInverse = root.matrixWorld.clone().invert();
  const byMaterial = new Map<string, { material: Material; geometries: BufferGeometry[] }>();

  // The contract lists the sheer nodes from the comb outwards, so within one
  // bee the wings blend over the hair and the hair over the contact shadow.
  const partNodes = Object.values(nodes).filter((name) => name !== nodes.root);
  for (const name of partNodes) {
    const node = root.getObjectByName(name);
    if (!(node instanceof Mesh) || Array.isArray(node.material)) {
      throw new Error(`Model ${file} needs one mesh and material in "${name}".`);
    }
    const material = node.material as Material;
    const geometry = (node.geometry as BufferGeometry).clone();
    geometry.applyMatrix4(rootInverse.clone().multiply(node.matrixWorld));
    const partCode =
      name === nodes.legs
        ? PART.legs
        : name === nodes.antennae
          ? PART.antennae
          : name === nodes.wings
            ? PART.wings
            : 'mark' in nodes && name === nodes.mark
              ? PART.mark
              : PART.body;
    geometry.setAttribute(
      'beePart',
      new Float32BufferAttribute(
        new Float32Array(geometry.getAttribute('position').count).fill(partCode),
        1,
      ),
    );
    const group = byMaterial.get(material.name) ?? { material, geometries: [] };
    group.geometries.push(geometry);
    byMaterial.set(material.name, group);
  }

  return [materials.body, materials.sheer].map((name) => {
    const group = byMaterial.get(name);
    if (!group) {
      throw new Error(`Model ${file} has no "${name}" material.`);
    }
    const geometry = mergeGeometries(group.geometries) as BufferGeometry | null;
    if (geometry === null) {
      throw new Error(`Model ${file} has mismatched "${name}" meshes.`);
    }
    for (const source of group.geometries) {
      source.dispose();
    }
    const material = new MeshStandardNodeMaterial().copy(group.material);
    material.name = group.material.name;
    material.positionNode = vertexMotion;
    prepareMaterial(material, name === materials.sheer);
    return { geometry, material };
  });
}

/** The TSL motion every bee material shares, and the clock that drives it. */
interface BeeAnimation {
  readonly vertexMotion: Node<'vec3'>;
  readonly seconds: number;
  advance(seconds: number): void;
  pause(): void;
}

function createBeeAnimation(): BeeAnimation {
  const time = uniform(0);
  const previousTime = uniform(0);
  const beeClock = createBeeClock();
  const motion = vec4(
    referenceAttribute('geometry.attributes.beeMotion', 'vec4') as unknown as Node<'vec4'>,
  );
  const partCode = attribute('beePart', 'float');
  const legs = step(PART.legs - 0.5, partCode).sub(step(PART.antennae - 0.5, partCode));
  const antennae = step(PART.antennae - 0.5, partCode).sub(step(PART.wings - 0.5, partCode));
  const wings = step(PART.wings - 0.5, partCode).sub(step(PART.mark - 0.5, partCode));
  // The queen and her court are posed by their matrices, so their motion holds
  // something else: body heading, gait phase, minus one minus the size of the
  // steps, and scale. A radius is never negative, so its sign tells them apart.
  const posed = step(motion.z, -0.5);
  const stepSize = motion.z.add(1).negate();
  const turnSpeed = motion.y.mul(posed.oneMinus());
  const radius = max(motion.z, 0);
  const animatedPosition = (shaderTime: typeof time) => {
    // For the bees with a route, motion = initial route angle, signed angular speed, radius (metres),
    // body scale. The matrix already points the bee along the initial tangent.
    const angle = motion.x.add(shaderTime.mul(turnSpeed));
    const initialHeading = motion.x.add(sign(turnSpeed).mul(Math.PI / 2));
    const startY = cos(initialHeading)
      .mul(positionGeometry.x)
      .negate()
      .sub(sin(initialHeading).mul(positionGeometry.z));
    const startZ = sin(initialHeading)
      .mul(positionGeometry.x)
      .negate()
      .add(cos(initialHeading).mul(positionGeometry.z));
    const turn = shaderTime.mul(turnSpeed);
    const turnCos = cos(turn);
    const turnSin = sin(turn);
    const walkY = sin(angle).sub(sin(motion.x)).mul(radius).negate();
    const walkZ = cos(angle).sub(cos(motion.x)).mul(radius);
    const gait = sin(
      mix(angle.mul(GAIT_PHASE_PER_ROUTE_RADIAN), motion.y, posed)
        .add(positionGeometry.z.mul(GAIT_PHASE_PER_BODY_METRE))
        .add(step(0, positionGeometry.x).mul(Math.PI)),
    ).mul(step(WALK_RADIUS_THRESHOLD_METRES, radius).add(stepSize.mul(posed)));
    const feelers = sin(shaderTime.mul(ANTENNA_FREQUENCY).add(motion.x));
    const flutter = sin(shaderTime.mul(WING_FREQUENCY).add(motion.x));
    const forward = gait.mul(legs).mul(GAIT_STEP).div(motion.w);
    const sideways = feelers.mul(antennae).mul(ANTENNA_SWAY).div(motion.w);
    const ownY = startY
      .sub(sin(initialHeading).mul(forward))
      .sub(cos(initialHeading).mul(sideways));
    const ownZ = startZ
      .add(cos(initialHeading).mul(forward))
      .sub(sin(initialHeading).mul(sideways));
    const turned = turnInPlane(ownY, ownZ, turnCos, turnSin);
    return vec3(
      gait.mul(legs).mul(GAIT_LIFT).add(flutter.mul(wings).mul(WING_LIFT)),
      walkY.add(turned.x.sub(startY).mul(motion.w)),
      walkZ.add(turned.y.sub(startZ).mul(motion.w)),
    );
  };
  const vertexMotion = Fn(() => {
    // Instancing has already rotated normalLocal into the face. Turn it again
    // by the walk angle before normal maps and lighting read it, in every pass.
    const turn = time.mul(turnSpeed);
    const rotatedNormal = turnInPlane(normalLocal.y, normalLocal.z, cos(turn), sin(turn));
    normalLocal.assign(vec3(normalLocal.x, rotatedNormal.x, rotatedNormal.y));
    positionPrevious.addAssign(animatedPosition(previousTime));
    return positionLocal.add(animatedPosition(time));
  })();

  return {
    vertexMotion,
    get seconds() {
      return beeClock.current;
    },
    advance(seconds: number): void {
      beeClock.advance(seconds);
      previousTime.value = beeClock.previous;
      time.value = beeClock.current;
    },
    pause(): void {
      beeClock.pause();
    },
  };
}

/** Sheer texels fainter than this are not drawn at all. */
const SHEER_ALPHA_FLOOR = 0.06;

/** Sets what the GLB cannot say about how the two materials are drawn. */
function prepareMaterial(material: Material, sheer: boolean): void {
  // The hive-sized occlusion radius would blacken a bee, as it does the comb.
  skipScreenSpaceAO(material);
  if (sheer) {
    // The outlines live in the texture's alpha: without it the sheets would be
    // pale rectangles, so they stay hidden until the maps are applied.
    material.visible = false;
    material.transparent = true;
    // Wings must not hide the wings and bees behind them.
    material.depthWrite = false;
    // Drops the faint noise texture compression leaves around the outlines.
    material.alphaTest = SHEER_ALPHA_FLOOR;
    material.side = DoubleSide;
    // One pass is enough for flat sheets; two would double the draw calls.
    material.forceSinglePass = true;
  }
}

/** Width, height and face offset of a comb face, in metres. */
interface FaceLayout {
  readonly width: number;
  readonly height: number;
  /** How far the cell openings stand from the midrib, in the face's local space. */
  readonly surface: number;
}

function faceLayout(kind: FrameKind, dimensionsInUse: HiveDimensions): FaceLayout {
  const { width, height } = combFaceSize(kind, dimensionsInUse);
  return {
    width: millimetresToMetres(width),
    height: millimetresToMetres(height),
    surface: millimetresToMetres(dimensionsInUse.comb.cellDepth),
  };
}

/** Turns +Y (the bee's back) onto +X, the outward normal of either comb face. */
const BEE_BASE_ROTATION = new Quaternion().setFromAxisAngle(new Vector3(0, 0, 1), -Math.PI / 2);
const HEADING_AXIS = new Vector3(1, 0, 0);

const scratchPosition = new Vector3();
const scratchScale = new Vector3();
const scratchHeading = new Quaternion();
const scratchQuaternion = new Quaternion();
const scratchMatrix = new Matrix4();

/**
 * One instance matrix per bee: it stands on the comb face, its back along +X,
 * its body turned by the seeded heading in the comb plane.
 */
function beeMatrix(bee: BeePlacement, layout: FaceLayout): Matrix4 {
  return standingMatrix(
    layout.surface + millimetresToMetres(bee.rise),
    (bee.v * layout.height) / 2,
    (bee.u * layout.width) / 2,
    bee.heading,
    bee.scale,
  );
}

/** The shared matrix of a bee standing at a point of the face, in metres. */
function standingMatrix(x: number, y: number, z: number, heading: number, scale: number): Matrix4 {
  scratchPosition.set(x, y, z);
  scratchHeading.setFromAxisAngle(HEADING_AXIS, heading);
  scratchQuaternion.multiplyQuaternions(scratchHeading, BEE_BASE_ROTATION);
  scratchScale.setScalar(scale);
  return scratchMatrix.compose(scratchPosition, scratchQuaternion, scratchScale);
}

/**
 * Builds one InstancedMesh per bee part for a face, all the bees of a kind
 * sharing the same matrices, so a face with a thousand bees costs two draw calls
 * per kind of bee on it and not one per bee (ADR 0005). The caller hangs the
 * group on that comb face, so the bees of the face turned away are not drawn.
 */
export function createBeeSwarm(
  bees: readonly BeePlacement[],
  models: BeeModels,
  kind: FrameKind,
  face: FrameFace,
  court: QueenCourt | null = null,
  dimensionsInUse: HiveDimensions = dimensions,
): Group {
  const layout = faceLayout(kind, dimensionsInUse);
  const group = new Group();
  group.name = `Bees_${face}`;
  for (const type of SWARM_TYPES) {
    const sameKind = bees.filter((bee) => bee.type === type);
    // Many super faces have no drone: they must not pay for empty draws.
    if (sameKind.length > 0) {
      group.add(...beeMeshes(sameKind, models.parts[type], layout, `${type}_${face}`));
    }
  }
  if (court !== null) {
    const queen = posedMeshes(1, models.parts.queen, `queen_${face}`);
    const workers = posedMeshes(court.members.length, models.parts.worker, `court_${face}`);
    group.add(...workers, ...queen);
    courtPosers.set(group, (seconds) => {
      poseMeshes(workers, layout, (index) => {
        const member = court.members[index] as QueenCourt['members'][number];
        return { pose: court.memberAt(member, seconds), scale: member.scale };
      });
      poseMeshes(queen, layout, () => ({ pose: court.queenAt(seconds), scale: 1 }));
    });
    poseCourt(group, models.seconds);
  }
  return group;
}

/** How to move the queen and her court, for the one swarm that has them. */
const courtPosers = new WeakMap<Group, (seconds: number) => void>();

/**
 * Moves the queen and her court to where they stand at a time of the bees' clock;
 * does nothing for a swarm without them. They pause, turn and follow each other,
 * which no circular route can say, and they are a dozen: so their matrices are
 * written for each draw, while the shader moves the rest of the face.
 */
export function poseCourt(swarm: Group, seconds: number): void {
  courtPosers.get(swarm)?.(seconds);
}

/** Meshes for bees whose matrices change at every draw. */
function posedMeshes(count: number, parts: readonly BeePart[], label: string): InstancedMesh[] {
  const motion = new InstancedBufferAttribute(new Float32Array(count * 4), 4);
  motion.setUsage(DynamicDrawUsage);
  return instancedParts(count, parts, motion, label).map((mesh) => {
    mesh.instanceMatrix.setUsage(DynamicDrawUsage);
    return mesh;
  });
}

function poseMeshes(
  meshes: readonly InstancedMesh[],
  layout: FaceLayout,
  poseOf: (index: number) => { readonly pose: CourtPose; readonly scale: number },
): void {
  const [first] = meshes;
  if (first === undefined) return;
  const motion = first.geometry.getAttribute('beeMotion') as InstancedBufferAttribute;
  for (let index = 0; index < first.count; index += 1) {
    const { pose, scale } = poseOf(index);
    const matrix = standingMatrix(
      layout.surface + millimetresToMetres(pose.rise),
      millimetresToMetres(pose.y),
      millimetresToMetres(pose.x),
      pose.heading,
      scale,
    );
    for (const mesh of meshes) mesh.setMatrixAt(index, matrix);
    const pace = Math.min(1, millimetresToMetres(pose.speed) / FULL_STEP_SPEED);
    motion.setXYZW(
      index,
      pose.heading,
      millimetresToMetres(pose.stride) * GAIT_PHASE_PER_METRE,
      -1 - pace,
      scale,
    );
  }
  motion.needsUpdate = true;
  for (const mesh of meshes) mesh.instanceMatrix.needsUpdate = true;
}

/** The instanced meshes of one kind of bee on a face, one per part. */
function beeMeshes(
  bees: readonly BeePlacement[],
  parts: readonly BeePart[],
  layout: FaceLayout,
  label: string,
): InstancedMesh[] {
  const motion = new Float32Array(bees.length * 4);
  bees.forEach((bee, index) => {
    motion.set(
      [bee.walk.phase, bee.walk.speed, millimetresToMetres(bee.walk.radius), bee.scale],
      index * 4,
    );
  });
  const meshes = instancedParts(bees.length, parts, new InstancedBufferAttribute(motion, 4), label);
  bees.forEach((bee, index) => {
    const matrix = beeMatrix(bee, layout);
    for (const mesh of meshes) mesh.setMatrixAt(index, matrix);
  });
  return meshes;
}

/**
 * One InstancedMesh per part, still without matrices. The merged vertex buffers
 * stay shared; only the motion attribute and a light geometry wrapper are
 * private to each face.
 */
function instancedParts(
  count: number,
  parts: readonly BeePart[],
  motion: InstancedBufferAttribute,
  label: string,
): InstancedMesh[] {
  return parts.map((part, index) => {
    const geometry = new BufferGeometry();
    geometry.setIndex(part.geometry.getIndex());
    for (const [name, buffer] of Object.entries(part.geometry.attributes)) {
      geometry.setAttribute(name, buffer);
    }
    geometry.setAttribute('beeMotion', motion);
    const mesh = new InstancedMesh(geometry, part.material, count);
    mesh.name = `BeePart_${index}_${label}`;
    mesh.castShadow = false;
    mesh.receiveShadow = false;
    // Bees do not answer rays yet: identifying one arrives with a later slice,
    // so a tap still reaches the cell under the swarm (R15).
    mesh.raycast = skipRaycast;
    // The seeded path stays inside the face, but the static instance bounds do
    // not include shader motion. The comb face controls visibility instead.
    mesh.frustumCulled = false;
    return mesh;
  });
}

/**
 * Frees a swarm's instance buffers. The bee geometries and materials are
 * shared for the session, so they stay.
 */
export function disposeBeeSwarm(swarm: Group): void {
  swarm.traverse((object) => {
    if (object instanceof InstancedMesh) {
      object.dispose();
      // Three's Geometries.onDispose frees every attribute in a geometry.
      // Detach shared vertex/index buffers so only private motion is released.
      object.geometry.setIndex(null);
      for (const name of Object.keys(object.geometry.attributes)) {
        if (name !== 'beeMotion') object.geometry.deleteAttribute(name);
      }
      object.geometry.dispose();
    }
  });
}
