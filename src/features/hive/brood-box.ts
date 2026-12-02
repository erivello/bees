import { Mesh, type Group } from 'three';
import { loadModel } from '../../core/assets';
import { broodBoxExternalSizeMetres, dimensions, type Size3 } from '../../domain/dimensions';
import { BROOD_BOX_MODEL_FILE, BROOD_BOX_NODES } from '../../domain/model-contract';

export interface BroodBoxPlacement {
  /** External size in metres, used to frame the camera and place the hive. */
  size: Size3;
  /** Height of the centre of the box above the ground, in metres. */
  centerY: number;
}

export function broodBoxPlacement(): BroodBoxPlacement {
  const size = broodBoxExternalSizeMetres(dimensions.broodBox);
  return { size, centerY: size.height / 2 };
}

export async function loadBroodBox(): Promise<Group> {
  const model = await loadModel(BROOD_BOX_MODEL_FILE);

  if (!model.getObjectByName(BROOD_BOX_NODES.root)) {
    throw new Error(`Model ${BROOD_BOX_MODEL_FILE} has no "${BROOD_BOX_NODES.root}" node.`);
  }

  model.traverse((child) => {
    if (child instanceof Mesh) {
      child.castShadow = true;
      child.receiveShadow = true;
    }
  });

  return model;
}
