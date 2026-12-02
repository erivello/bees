import { Group, Mesh, type Object3D } from 'three';
import { loadModel } from '../../core/assets';
import type { Point3 } from '../../domain/dimensions';
import { hiveLayout } from '../../domain/hive';
import {
  BOTTOM_BOARD_MODEL_FILE,
  BOTTOM_BOARD_NODES,
  BROOD_FRAME_MODEL_FILE,
  BROOD_FRAME_NODES,
  ENTRANCE_REDUCER_MODEL_FILE,
  ENTRANCE_REDUCER_NODES,
  LANDING_BOARD_MODEL_FILE,
  LANDING_BOARD_NODES,
  TRAY_MODEL_FILE,
  TRAY_NODES,
} from '../../domain/model-contract';
import { loadBroodBox } from './brood-box';

async function loadComponent(fileName: string, rootName: string): Promise<Group> {
  const model = await loadModel(fileName);

  if (!model.getObjectByName(rootName)) {
    throw new Error(`Model ${fileName} has no "${rootName}" node.`);
  }

  model.traverse((child) => {
    if (child instanceof Mesh) {
      child.castShadow = true;
      child.receiveShadow = true;
    }
  });

  return model;
}

function place(object: Object3D, position: Point3): void {
  object.position.set(position.x, position.y, position.z);
}

/**
 * Loads the modelled hive components and assembles the bottom of the hive:
 * screened bottom board, tray, landing board, entrance reducer, brood box and
 * ten empty brood frames at the spacing from dimensions.json.
 */
export async function loadHive(): Promise<Group> {
  const [bottomBoard, tray, landingBoard, entranceReducer, broodBox, frame] = await Promise.all([
    loadComponent(BOTTOM_BOARD_MODEL_FILE, BOTTOM_BOARD_NODES.root),
    loadComponent(TRAY_MODEL_FILE, TRAY_NODES.root),
    loadComponent(LANDING_BOARD_MODEL_FILE, LANDING_BOARD_NODES.root),
    loadComponent(ENTRANCE_REDUCER_MODEL_FILE, ENTRANCE_REDUCER_NODES.root),
    loadBroodBox(),
    loadComponent(BROOD_FRAME_MODEL_FILE, BROOD_FRAME_NODES.root),
  ]);

  const layout = hiveLayout();
  const hive = new Group();
  hive.name = 'Hive';

  place(bottomBoard, layout.bottomBoard);
  place(tray, layout.tray);
  place(landingBoard, layout.landingBoard);
  place(entranceReducer, layout.entranceReducer);
  place(broodBox, layout.broodBox);

  const frames = new Group();
  frames.name = 'BroodFrames';

  layout.frames.forEach((position, index) => {
    const clone = frame.clone(true);
    clone.name = `BroodFrame_${index + 1}`;
    place(clone, position);
    frames.add(clone);
  });

  hive.add(bottomBoard, tray, landingBoard, entranceReducer, broodBox, frames);
  return hive;
}
