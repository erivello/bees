import { Group } from 'three';
import { frameRackPlacement } from '../../domain/frame-rack';
import { FRAME_RACK_MODEL_FILE, FRAME_RACK_NODES } from '../../domain/model-contract';
import { loadComponent } from '../hive/hive';

/**
 * Loads the wooden frame rack that stands on the right of the hive and places
 * it relative to the hive, always in the scene. The inspected frames hang from
 * it; the frame inspection adds and removes them as children of this group.
 */
export async function loadFrameRack(): Promise<Group> {
  const model = await loadComponent(FRAME_RACK_MODEL_FILE, FRAME_RACK_NODES.root);

  const placement = frameRackPlacement();
  const root = new Group();
  root.name = 'FrameRackStand';
  root.position.set(placement.x, placement.y, placement.z);
  root.add(model);
  return root;
}
