import {
  BoxGeometry,
  Group,
  InstancedMesh,
  Matrix4,
  Mesh,
  MeshStandardMaterial,
  Texture,
  Vector3,
} from 'three';
import { describe, expect, it } from 'vitest';
import { applyTextureSetsToMaterials } from '../../core/hive-textures';
import type { BeePlacement } from '../../domain/bees';
import { dimensions, millimetresToMetres } from '../../domain/dimensions';
import { WORKER_BEE_MATERIALS, WORKER_BEE_NODES } from '../../domain/model-contract';
import { createBeeSwarm, mergeWorkerBeeParts } from './bees';

/** A stand-in for the worker GLB: one box per documented node. */
function createModel(skipped?: string): Group {
  const body = new MeshStandardMaterial({ name: WORKER_BEE_MATERIALS.body });
  const sheer = new MeshStandardMaterial({ name: WORKER_BEE_MATERIALS.sheer });
  const { root: rootName, contactShadow, fur, wings, ...opaque } = WORKER_BEE_NODES;
  const root = new Group();
  root.name = rootName;
  const add = (name: string, material: MeshStandardMaterial): void => {
    if (name === skipped) return;
    const mesh = new Mesh(new BoxGeometry(), material);
    mesh.name = name;
    root.add(mesh);
  };
  Object.values(opaque).forEach((name) => add(name, body));
  [contactShadow, fur, wings].forEach((name) => add(name, sheer));
  return new Group().add(root);
}

describe('worker bee model', () => {
  it('merges the nodes into one part per material, so a face costs two draw calls', () => {
    const { parts } = mergeWorkerBeeParts(createModel());
    const boxVertices = new BoxGeometry().getAttribute('position').count;

    expect(parts.map((part) => part.material.name)).toEqual(['BeeBody', 'BeeWing']);
    expect(parts.map((part) => part.geometry.getAttribute('position').count)).toEqual([
      5 * boxVertices,
      3 * boxVertices,
    ]);
    expect(parts[0]?.material.transparent).toBe(false);
    expect(parts[1]?.material.transparent).toBe(true);
    expect(parts[1]?.material.depthWrite).toBe(false);
  });

  it('hides the sheer parts until their alpha map is there', () => {
    const materials = mergeWorkerBeeParts(createModel()).parts.map((part) => part.material);
    expect(materials.map((material) => material.visible)).toEqual([true, false]);

    applyTextureSetsToMaterials(materials, new Map());
    expect(materials.map((material) => material.visible)).toEqual([true, false]);

    const maps = { basecolor: new Texture() };
    applyTextureSetsToMaterials(
      materials,
      new Map(materials.map((material) => [material.name, maps])),
    );
    expect(materials.map((material) => material.visible)).toEqual([true, true]);
  });

  it('rejects a model without a documented node', () => {
    expect(() => mergeWorkerBeeParts(createModel(WORKER_BEE_NODES.wings))).toThrow(/Wings/);
  });
});

describe('bee swarm', () => {
  it('stands each bee on the comb, back outwards, lifted by the cappings', () => {
    const model = mergeWorkerBeeParts(createModel());
    const bee: BeePlacement = { type: 'worker', u: 0, v: 0, heading: 0, scale: 1, rise: 2 };
    const mesh = createBeeSwarm([bee], model, 'brood', 'front').children[0] as InstancedMesh;

    const matrix = new Matrix4();
    mesh.getMatrixAt(0, matrix);
    const position = new Vector3().setFromMatrixPosition(matrix);
    expect(position.x).toBeCloseTo(millimetresToMetres(dimensions.comb.cellDepth + 2));
    expect(new Vector3(0, 1, 0).transformDirection(matrix).x).toBeCloseTo(1);
    // The body lies along the direction the domain calls heading 0.
    expect(new Vector3(0, 0, 1).transformDirection(matrix).z).toBeCloseTo(1);
    expect(mesh.castShadow).toBe(false);
  });
});
