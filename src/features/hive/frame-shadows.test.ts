import { describe, expect, it } from 'vitest';
import { BoxGeometry, Group, Mesh, MeshBasicMaterial } from 'three';
import { setFrameShadows } from './frame-shadows';

function frameWithMesh(name: string, frameNumber: number): { frame: Group; mesh: Mesh } {
  const frame = new Group();
  frame.name = name;
  frame.userData.frameNumber = frameNumber;
  const mesh = new Mesh(new BoxGeometry(1, 1, 1), new MeshBasicMaterial());
  frame.add(mesh);
  return { frame, mesh };
}

describe('frame shadows (R6)', () => {
  it('turns shadows off for the wooden frames left in the hive, not for a held one', () => {
    const root = new Group();
    const { frame, mesh } = frameWithMesh('BroodFrame_4', 4);
    root.add(frame);

    const heldPivot = new Group();
    heldPivot.name = 'HeldBroodFrame';
    const held = frameWithMesh('BroodFrame_5', 5);
    held.mesh.castShadow = true;
    heldPivot.add(held.frame);
    root.add(heldPivot);

    setFrameShadows(root, true);
    expect(mesh.castShadow).toBe(true);
    expect(held.mesh.castShadow).toBe(true);

    setFrameShadows(root, false);
    expect(mesh.castShadow).toBe(false);
    // The frame in hand is not "left in the hive": it keeps its shadow.
    expect(held.mesh.castShadow).toBe(true);
  });
});
