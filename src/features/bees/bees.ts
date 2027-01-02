import {
  BufferGeometry,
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
import type { BeePlacement } from '../../domain/bees';
import { combFaceSize, type FrameFace, type FrameKind } from '../../domain/comb';
import { dimensions, millimetresToMetres, type HiveDimensions } from '../../domain/dimensions';
import {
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
const PART = { body: 0, legs: 1, antennae: 2, wings: 3 } as const;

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

/** All the parts of the worker that share a material, as one geometry. */
export interface WorkerBeePart {
  readonly geometry: BufferGeometry;
  readonly material: Material;
}

/**
 * The loaded worker bee, one part per material. Every part is drawn with one
 * InstancedMesh per comb face, never as one mesh per bee (ADR 0005).
 */
export interface WorkerBeeModel {
  readonly parts: readonly WorkerBeePart[];
  /** Advances the shared shader clock only by visible, bounded frame time. */
  advance(seconds: number): void;
  pause(): void;
}

/**
 * Loads the worker bee GLB and merges its nodes by material, in the bee's own
 * space, with the feet at the origin and the body facing +Z: the nodes stay
 * separate in the file, but a face of bees costs one draw call per material.
 * The parts are shared by every swarm for the whole session, so disposing a
 * swarm must not free them.
 */
export async function loadWorkerBeeModel(): Promise<WorkerBeeModel> {
  return mergeWorkerBeeParts(await loadModel(WORKER_BEE_MODEL_FILE));
}

/** Merges the nodes of a loaded worker by material, in the contract's order. */
export function mergeWorkerBeeParts(model: Group): WorkerBeeModel {
  const root = model.getObjectByName(WORKER_BEE_NODES.root);
  if (!root) {
    throw new Error(`Model ${WORKER_BEE_MODEL_FILE} has no "${WORKER_BEE_NODES.root}" node.`);
  }

  model.updateMatrixWorld(true);
  const rootInverse = root.matrixWorld.clone().invert();
  const byMaterial = new Map<string, { material: Material; geometries: BufferGeometry[] }>();

  // The contract lists the sheer nodes from the comb outwards, so within one
  // bee the wings blend over the hair and the hair over the contact shadow.
  const partNodes = Object.values(WORKER_BEE_NODES).filter(
    (name) => name !== WORKER_BEE_NODES.root,
  );
  for (const name of partNodes) {
    const node = root.getObjectByName(name);
    if (!(node instanceof Mesh) || Array.isArray(node.material)) {
      throw new Error(`Model ${WORKER_BEE_MODEL_FILE} needs one mesh and material in "${name}".`);
    }
    const material = node.material as Material;
    const geometry = (node.geometry as BufferGeometry).clone();
    geometry.applyMatrix4(rootInverse.clone().multiply(node.matrixWorld));
    const partCode =
      name === WORKER_BEE_NODES.legs
        ? PART.legs
        : name === WORKER_BEE_NODES.antennae
          ? PART.antennae
          : name === WORKER_BEE_NODES.wings
            ? PART.wings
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

  const time = uniform(0);
  const previousTime = uniform(0);
  const beeClock = createBeeClock();
  const motion = vec4(
    referenceAttribute('geometry.attributes.beeMotion', 'vec4') as unknown as Node<'vec4'>,
  );
  const partCode = attribute('beePart', 'float');
  const legs = step(PART.legs - 0.5, partCode).sub(step(PART.antennae - 0.5, partCode));
  const antennae = step(PART.antennae - 0.5, partCode).sub(step(PART.wings - 0.5, partCode));
  const wings = step(PART.wings - 0.5, partCode);
  const animatedPosition = (shaderTime: typeof time) => {
    // motion = initial route angle, signed angular speed, radius (metres),
    // body scale. The matrix already points the bee along the initial tangent.
    const angle = motion.x.add(shaderTime.mul(motion.y));
    const initialHeading = motion.x.add(sign(motion.y).mul(Math.PI / 2));
    const startY = cos(initialHeading)
      .mul(positionGeometry.x)
      .negate()
      .sub(sin(initialHeading).mul(positionGeometry.z));
    const startZ = sin(initialHeading)
      .mul(positionGeometry.x)
      .negate()
      .add(cos(initialHeading).mul(positionGeometry.z));
    const turn = shaderTime.mul(motion.y);
    const turnCos = cos(turn);
    const turnSin = sin(turn);
    const walkY = sin(angle).sub(sin(motion.x)).mul(motion.z).negate();
    const walkZ = cos(angle).sub(cos(motion.x)).mul(motion.z);
    const gait = sin(
      angle
        .mul(GAIT_PHASE_PER_ROUTE_RADIAN)
        .add(positionGeometry.z.mul(GAIT_PHASE_PER_BODY_METRE))
        .add(step(0, positionGeometry.x).mul(Math.PI)),
    ).mul(step(WALK_RADIUS_THRESHOLD_METRES, motion.z));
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
    const turn = time.mul(motion.y);
    const rotatedNormal = turnInPlane(normalLocal.y, normalLocal.z, cos(turn), sin(turn));
    normalLocal.assign(vec3(normalLocal.x, rotatedNormal.x, rotatedNormal.y));
    positionPrevious.addAssign(animatedPosition(previousTime));
    return positionLocal.add(animatedPosition(time));
  })();

  const parts = [WORKER_BEE_MATERIALS.body, WORKER_BEE_MATERIALS.sheer].map((name) => {
    const group = byMaterial.get(name);
    if (!group) {
      throw new Error(`Model ${WORKER_BEE_MODEL_FILE} has no "${name}" material.`);
    }
    const geometry = mergeGeometries(group.geometries) as BufferGeometry | null;
    if (geometry === null) {
      throw new Error(`Model ${WORKER_BEE_MODEL_FILE} has mismatched "${name}" meshes.`);
    }
    for (const source of group.geometries) {
      source.dispose();
    }
    const material = new MeshStandardNodeMaterial().copy(group.material);
    material.name = group.material.name;
    material.positionNode = vertexMotion;
    prepareMaterial(material);
    return { geometry, material };
  });

  return {
    parts,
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
function prepareMaterial(material: Material): void {
  // The hive-sized occlusion radius would blacken a bee, as it does the comb.
  skipScreenSpaceAO(material);
  if (material.name === WORKER_BEE_MATERIALS.sheer) {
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
  scratchPosition.set(
    layout.surface + millimetresToMetres(bee.rise),
    (bee.v * layout.height) / 2,
    (bee.u * layout.width) / 2,
  );
  scratchHeading.setFromAxisAngle(HEADING_AXIS, bee.heading);
  scratchQuaternion.multiplyQuaternions(scratchHeading, BEE_BASE_ROTATION);
  scratchScale.setScalar(bee.scale);
  return scratchMatrix.compose(scratchPosition, scratchQuaternion, scratchScale);
}

/**
 * Builds one InstancedMesh per worker part for a face, all sharing the same
 * per-bee matrices, so a face with a thousand bees costs one draw call per
 * part and not one per bee (ADR 0005). The caller hangs the group on that comb
 * face, so the bees of the face turned away are not drawn.
 */
export function createBeeSwarm(
  bees: readonly BeePlacement[],
  model: WorkerBeeModel,
  kind: FrameKind,
  face: FrameFace,
  dimensionsInUse: HiveDimensions = dimensions,
): Group {
  const layout = faceLayout(kind, dimensionsInUse);
  const group = new Group();
  group.name = `Bees_${face}`;
  if (bees.length === 0) {
    return group;
  }

  const matrices = bees.map((bee) => beeMatrix(bee, layout).clone());
  // The merged vertex buffers stay shared; only the per-swarm motion attribute
  // and a light geometry wrapper are private to each face.
  const motion = new Float32Array(bees.length * 4);
  bees.forEach((bee, index) => {
    motion.set(
      [bee.walk.phase, bee.walk.speed, millimetresToMetres(bee.walk.radius), bee.scale],
      index * 4,
    );
  });
  for (const [index, part] of model.parts.entries()) {
    const geometry = new BufferGeometry();
    geometry.setIndex(part.geometry.getIndex());
    for (const [name, buffer] of Object.entries(part.geometry.attributes)) {
      geometry.setAttribute(name, buffer);
    }
    geometry.setAttribute('beeMotion', new InstancedBufferAttribute(motion, 4));
    const mesh = new InstancedMesh(geometry, part.material, bees.length);
    mesh.name = `BeePart_${index}_${face}`;
    mesh.castShadow = false;
    mesh.receiveShadow = false;
    // Bees do not answer rays yet: identifying one arrives with a later slice,
    // so a tap still reaches the cell under the swarm (R15).
    mesh.raycast = skipRaycast;
    for (let bee = 0; bee < matrices.length; bee += 1) {
      mesh.setMatrixAt(bee, matrices[bee] as Matrix4);
    }
    mesh.instanceMatrix.needsUpdate = true;
    // The seeded path stays inside the face, but the static instance bounds do
    // not include shader motion. The comb face controls visibility instead.
    mesh.frustumCulled = false;
    group.add(mesh);
  }

  return group;
}

/**
 * Frees a swarm's instance buffers. The worker geometries and materials are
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
