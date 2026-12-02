import { Mesh, type Group } from 'three';
import { loadModel } from '../../core/assets';
import { BROOD_BOX_MODEL_FILE, BROOD_BOX_NODES } from '../../domain/model-contract';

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
