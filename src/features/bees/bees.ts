import {
  BufferGeometry,
  DoubleSide,
  Group,
  InstancedMesh,
  Matrix4,
  Mesh,
  Quaternion,
  Vector3,
  type Material,
} from 'three';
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
    const group = byMaterial.get(material.name) ?? { material, geometries: [] };
    group.geometries.push(geometry);
    byMaterial.set(material.name, group);
  }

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
    prepareMaterial(group.material);
    return { geometry, material: group.material };
  });

  return { parts };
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
  for (const [index, part] of model.parts.entries()) {
    const mesh = new InstancedMesh(part.geometry, part.material, bees.length);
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
    mesh.computeBoundingSphere();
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
    }
  });
}
