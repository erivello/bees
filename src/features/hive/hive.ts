import { Group, Mesh, type Object3D } from 'three';
import { loadModel } from '../../core/assets';
import type { Point3 } from '../../domain/dimensions';
import { hiveLayout } from '../../domain/hive';
import type { RemovableComponent } from '../../domain/hive-opening';
import {
  BOTTOM_BOARD_MODEL_FILE,
  BOTTOM_BOARD_NODES,
  BROOD_FRAME_MODEL_FILE,
  BROOD_FRAME_NAME_PREFIX,
  BROOD_FRAME_NODES,
  ENTRANCE_REDUCER_MODEL_FILE,
  ENTRANCE_REDUCER_NODES,
  INNER_COVER_MODEL_FILE,
  INNER_COVER_NODES,
  LANDING_BOARD_MODEL_FILE,
  LANDING_BOARD_NODES,
  QUEEN_EXCLUDER_MODEL_FILE,
  QUEEN_EXCLUDER_NODES,
  ROOF_MODEL_FILE,
  ROOF_NODES,
  SUPER_BOX_MODEL_FILE,
  SUPER_BOX_NODES,
  SUPER_FRAME_MODEL_FILE,
  SUPER_FRAME_NAME_PREFIX,
  SUPER_FRAME_NODES,
  TRAY_MODEL_FILE,
  TRAY_NODES,
} from '../../domain/model-contract';
import { loadBroodBox } from './brood-box';

/**
 * Loads one GLB and checks it has the root node the code looks up, marking its
 * meshes as shadow casters and receivers. Shared by the hive and the rack.
 */
export async function loadComponent(fileName: string, rootName: string): Promise<Group> {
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

/** The components the beekeeper can take off, grouped so each moves as a unit. */
export interface RemovableComponents {
  roof: Group;
  innerCover: Group;
  super: Group;
  queenExcluder: Group;
}

export interface LoadedHive {
  /** The complete closed hive, relative to the ground under its bottom board. */
  root: Group;
  removable: RemovableComponents;
  /** Where each removable component sits when the hive is closed, in metres. */
  installed: Record<RemovableComponent, Point3>;
}

function removableGroup(name: string, component: RemovableComponent, objects: Object3D[]): Group {
  const group = new Group();
  group.name = name;
  group.userData.component = component;
  group.add(...objects);
  return group;
}

/**
 * Loads the modelled hive components and assembles the complete closed hive:
 * screened bottom board, tray, landing board, entrance reducer, brood box with
 * ten brood frames, queen excluder, super with nine super frames, inner cover
 * and metal roof. Frames hang cold-way, side by side across the width at the
 * spacing from dimensions.json, with their lugs on the box rebates.
 *
 * The roof, inner cover, super (with its frames) and queen excluder are each
 * wrapped in a group so the inspection can move them as a single piece.
 */
export async function loadHive(): Promise<LoadedHive> {
  const [
    bottomBoard,
    tray,
    landingBoard,
    entranceReducer,
    broodBox,
    frame,
    queenExcluder,
    superBox,
    superFrame,
    innerCover,
    roof,
  ] = await Promise.all([
    loadComponent(BOTTOM_BOARD_MODEL_FILE, BOTTOM_BOARD_NODES.root),
    loadComponent(TRAY_MODEL_FILE, TRAY_NODES.root),
    loadComponent(LANDING_BOARD_MODEL_FILE, LANDING_BOARD_NODES.root),
    loadComponent(ENTRANCE_REDUCER_MODEL_FILE, ENTRANCE_REDUCER_NODES.root),
    loadBroodBox(),
    loadComponent(BROOD_FRAME_MODEL_FILE, BROOD_FRAME_NODES.root),
    loadComponent(QUEEN_EXCLUDER_MODEL_FILE, QUEEN_EXCLUDER_NODES.root),
    loadComponent(SUPER_BOX_MODEL_FILE, SUPER_BOX_NODES.root),
    loadComponent(SUPER_FRAME_MODEL_FILE, SUPER_FRAME_NODES.root),
    loadComponent(INNER_COVER_MODEL_FILE, INNER_COVER_NODES.root),
    loadComponent(ROOF_MODEL_FILE, ROOF_NODES.root),
  ]);

  const layout = hiveLayout();
  const hive = new Group();
  hive.name = 'Hive';

  place(bottomBoard, layout.bottomBoard);
  place(tray, layout.tray);
  place(landingBoard, layout.landingBoard);
  place(entranceReducer, layout.entranceReducer);
  place(broodBox, layout.broodBox);
  place(queenExcluder, layout.queenExcluder);
  place(superBox, layout.superBox);
  place(innerCover, layout.innerCover);
  place(roof, layout.roof);

  const frames = new Group();
  frames.name = 'BroodFrames';

  layout.frames.forEach((position, index) => {
    const clone = frame.clone(true);
    clone.name = `${BROOD_FRAME_NAME_PREFIX}${index + 1}`;
    clone.userData.frameNumber = index + 1;
    clone.userData.frameKind = 'brood';
    place(clone, position);
    frames.add(clone);
  });

  const superFrames = new Group();
  superFrames.name = 'SuperFrames';

  layout.superFrames.forEach((position, index) => {
    const clone = superFrame.clone(true);
    clone.name = `${SUPER_FRAME_NAME_PREFIX}${index + 1}`;
    clone.userData.frameNumber = index + 1;
    clone.userData.frameKind = 'super';
    place(clone, position);
    superFrames.add(clone);
  });

  const removable: RemovableComponents = {
    roof: removableGroup('RemovableRoof', 'roof', [roof]),
    innerCover: removableGroup('RemovableInnerCover', 'innerCover', [innerCover]),
    super: removableGroup('RemovableSuper', 'super', [superBox, superFrames]),
    queenExcluder: removableGroup('RemovableQueenExcluder', 'queenExcluder', [queenExcluder]),
  };

  hive.add(
    bottomBoard,
    tray,
    landingBoard,
    entranceReducer,
    broodBox,
    frames,
    removable.queenExcluder,
    removable.super,
    removable.innerCover,
    removable.roof,
  );

  return {
    root: hive,
    removable,
    installed: {
      roof: layout.roof,
      innerCover: layout.innerCover,
      super: layout.superBox,
      queenExcluder: layout.queenExcluder,
    },
  };
}
