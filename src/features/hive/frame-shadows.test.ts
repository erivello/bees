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
  it('turns shadows off for the wooden frames left in the hive, leaving a held one untouched', () => {
    const root = new Group();
    const { frame, mesh } = frameWithMesh('BroodFrame_4', 4);
    root.add(frame);

    const heldPivot = new Group();
    heldPivot.name = 'HeldBroodFrame';
    const held = frameWithMesh('BroodFrame_5', 5);
    held.mesh.castShadow = false;
    heldPivot.add(held.frame);
    root.add(heldPivot);

    setFrameShadows(root, true);
    expect(mesh.castShadow).toBe(true);
    // The held frame is not "left in the hive": its shadows are not touched,
    // so a frame lifted at Low stays without shadows (it is reset on put-back).
    expect(held.mesh.castShadow).toBe(false);

    held.mesh.castShadow = true;
    setFrameShadows(root, false);
    expect(mesh.castShadow).toBe(false);
    expect(held.mesh.castShadow).toBe(true);
  });
});
