import { Group, Mesh } from 'three';
import { loadModel } from '../../core/assets';
import { frameRackPlacement } from '../../domain/frame-rack';
import { FRAME_RACK_MODEL_FILE, FRAME_RACK_NODES } from '../../domain/model-contract';

/**
 * Loads the wooden frame rack that stands on the right of the hive and places
 * it relative to the hive, always in the scene. The inspected frames hang from
 * it; the frame inspection adds and removes them as children of this group.
 */
export async function loadFrameRack(): Promise<Group> {
  const model = await loadModel(FRAME_RACK_MODEL_FILE);

  if (!model.getObjectByName(FRAME_RACK_NODES.root)) {
    throw new Error(`Model ${FRAME_RACK_MODEL_FILE} has no "${FRAME_RACK_NODES.root}" node.`);
  }

  model.traverse((child) => {
    if (child instanceof Mesh) {
      child.castShadow = true;
      child.receiveShadow = true;
    }
  });

  const placement = frameRackPlacement();
  const root = new Group();
  root.name = 'FrameRackStand';
  root.position.set(placement.x, placement.y, placement.z);
  root.add(model);
  return root;
}
