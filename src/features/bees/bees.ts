import {
  BufferGeometry,
  Group,
  InstancedMesh,
  Matrix4,
  Mesh,
  Quaternion,
  Vector3,
  type Material,
} from 'three';
import { loadModel } from '../../core/assets';
import { skipRaycast } from '../../core/pick';
import type { BeePlacement, FrameBees } from '../../domain/bees';
import {
  combCellSize,
  combGrid,
  combRowSpacing,
  superCombGrid,
  type FrameFace,
  type FrameKind,
} from '../../domain/comb';
import { dimensions, millimetresToMetres, type HiveDimensions } from '../../domain/dimensions';
import { WORKER_BEE_MODEL_FILE, WORKER_BEE_NODES } from '../../domain/model-contract';

/** One mesh of the worker model, ready to be copied by instancing. */
export interface WorkerBeePart {
  readonly geometry: BufferGeometry;
  readonly material: Material;
}

/**
 * The loaded worker bee, split into its mesh parts. Every part is drawn with
 * one InstancedMesh per comb face, never as one mesh per bee (ADR 0005).
 */
export interface WorkerBeeModel {
  readonly parts: readonly WorkerBeePart[];
}

/**
 * Loads the worker bee GLB and turns its mesh nodes into parts in the bee's own
 * space, with the feet at the origin and the body facing +Z. The geometries are
 * shared by every swarm for the whole session, so disposing a frame must not
 * free them.
 */
export async function loadWorkerBeeModel(): Promise<WorkerBeeModel> {
  const model = await loadModel(WORKER_BEE_MODEL_FILE);
  const root = model.getObjectByName(WORKER_BEE_NODES.root);
  if (!root) {
    throw new Error(`Model ${WORKER_BEE_MODEL_FILE} has no "${WORKER_BEE_NODES.root}" node.`);
  }

  model.updateMatrixWorld(true);
  const rootInverse = root.matrixWorld.clone().invert();
  const parts: WorkerBeePart[] = [];

  root.traverse((object) => {
    if (!(object instanceof Mesh)) {
      return;
    }
    const material = Array.isArray(object.material) ? object.material[0] : object.material;
    if (!material) {
      return;
    }

    const geometry = object.geometry.clone();
    geometry.applyMatrix4(rootInverse.clone().multiply(object.matrixWorld));
    parts.push({ geometry, material });
  });

  if (parts.length === 0) {
    throw new Error(`Model ${WORKER_BEE_MODEL_FILE} has no meshes.`);
  }

  return { parts };
}

/** The swarm on both comb faces, ready to hang on a comb (ADR 0005). */
export interface BeeSwarm {
  readonly front: Group;
  readonly back: Group;
}

/** Width, height and face offset of a comb face, in metres. */
interface FaceLayout {
  readonly width: number;
  readonly height: number;
  /** How far the cell openings stand from the midrib, in the face's local space. */
  readonly surface: number;
}

function faceLayout(kind: FrameKind, dimensionsInUse: HiveDimensions): FaceLayout {
  const grid = kind === 'super' ? superCombGrid(dimensionsInUse) : combGrid(dimensionsInUse);
  const cellSize = combCellSize('worker', dimensionsInUse);
  return {
    width: millimetresToMetres(grid.columns * cellSize),
    height: millimetresToMetres(grid.rows * combRowSpacing(cellSize)),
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
  scratchPosition.set(layout.surface, (bee.v * layout.height) / 2, (bee.u * layout.width) / 2);
  scratchHeading.setFromAxisAngle(HEADING_AXIS, bee.heading);
  scratchQuaternion.multiplyQuaternions(scratchHeading, BEE_BASE_ROTATION);
  scratchScale.setScalar(bee.scale);
  return scratchMatrix.compose(scratchPosition, scratchQuaternion, scratchScale);
}

/**
 * Builds one InstancedMesh per worker part for a face, all sharing the same
 * per-bee matrices, so a face with a thousand bees costs one draw call per
 * part and not one per bee (ADR 0005).
 */
function createFaceSwarm(
  face: FrameFace,
  bees: readonly BeePlacement[],
  model: WorkerBeeModel,
  layout: FaceLayout,
): Group {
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
 * The workers of one frame as two groups of instanced bees, one per comb face.
 * The caller hangs them on the matching comb face, so the held frame's hidden
 * face hides its bees with it and a frame on the rack shows both.
 */
export function createBeeSwarm(
  bees: FrameBees,
  model: WorkerBeeModel,
  kind: FrameKind,
  dimensionsInUse: HiveDimensions = dimensions,
): BeeSwarm {
  const layout = faceLayout(kind, dimensionsInUse);
  return {
    front: createFaceSwarm('front', bees.front, model, layout),
    back: createFaceSwarm('back', bees.back, model, layout),
  };
}

/**
 * Drops a swarm from its comb faces and frees its instance buffers. The worker
 * geometries and materials are shared for the session, so they stay.
 */
export function disposeBeeSwarm(swarm: BeeSwarm): void {
  for (const group of [swarm.front, swarm.back]) {
    group.traverse((object) => {
      if (object instanceof InstancedMesh) {
        object.dispose();
      }
    });
    group.removeFromParent();
  }
}
