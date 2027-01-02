import {
  BoxGeometry,
  Color,
  Group,
  InstancedMesh,
  Matrix4,
  Mesh,
  MeshStandardMaterial,
  Texture,
  Vector3,
} from 'three';
import { MeshStandardNodeMaterial } from 'three/webgpu';
import { describe, expect, it } from 'vitest';
import { applyTextureSetsToMaterials } from '../../core/hive-textures';
import type { BeePlacement } from '../../domain/bees';
import { dimensions, millimetresToMetres } from '../../domain/dimensions';
import {
  DRONE_BEE_MATERIALS,
  DRONE_BEE_NODES,
  QUEEN_BEE_MATERIALS,
  QUEEN_BEE_NODES,
  WORKER_BEE_MATERIALS,
  WORKER_BEE_NODES,
} from '../../domain/model-contract';
import {
  createQueenCourt,
  QUEEN_BIRTH_YEAR,
  queenHome,
  queenMarkColour,
  type CourtPose,
} from '../../domain/queen';
import {
  createBeeClock,
  createBeeModels,
  createBeeSwarm,
  disposeBeeSwarm,
  poseCourt,
} from './bees';

describe('bee animation clock', () => {
  it('keeps the previous pose, caps long frames and restarts without a time jump', () => {
    const clock = createBeeClock();
    clock.advance(10);
    expect([clock.current, clock.previous]).toEqual([0, 0]);
    clock.advance(0.02);
    expect([clock.current, clock.previous]).toEqual([0.02, 0]);
    clock.advance(30);
    expect(clock.current).toBeCloseTo(0.07);
    expect(clock.previous).toBeCloseTo(0.02);
    clock.pause();
    clock.advance(3600);
    expect(clock.current).toBeCloseTo(0.07);
    expect(clock.previous).toBeCloseTo(0.07);
    clock.advance(0.01);
    expect(clock.current).toBeCloseTo(0.08);
  });
});

/** A stand-in for a bee GLB: one box per documented node. */
function createModel(
  nodes: typeof WORKER_BEE_NODES | typeof DRONE_BEE_NODES | typeof QUEEN_BEE_NODES,
  materials: typeof WORKER_BEE_MATERIALS | typeof DRONE_BEE_MATERIALS | typeof QUEEN_BEE_MATERIALS,
  skipped?: string,
): Group {
  const body = new MeshStandardMaterial({ name: materials.body });
  const sheer = new MeshStandardMaterial({ name: materials.sheer });
  const { root: rootName, contactShadow, fur, wings, ...opaque } = nodes;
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

function createModels(skipped?: string) {
  return createBeeModels({
    worker: createModel(WORKER_BEE_NODES, WORKER_BEE_MATERIALS, skipped),
    drone: createModel(DRONE_BEE_NODES, DRONE_BEE_MATERIALS, skipped),
    queen: createModel(QUEEN_BEE_NODES, QUEEN_BEE_MATERIALS, skipped),
  });
}

describe('bee models', () => {
  it('merges the nodes into one part per material, so a face costs two draw calls', () => {
    const models = createModels();
    const parts = models.parts.worker;
    const boxVertices = new BoxGeometry().getAttribute('position').count;

    expect(parts.map((part) => part.material.name)).toEqual(['BeeBody', 'BeeWing']);
    expect(parts.map((part) => part.geometry.getAttribute('position').count)).toEqual([
      5 * boxVertices,
      3 * boxVertices,
    ]);
    expect(parts[0]?.material.transparent).toBe(false);
    expect(parts[1]?.material.transparent).toBe(true);
    expect(parts[1]?.material.depthWrite).toBe(false);
    expect(parts.every((part) => part.material instanceof MeshStandardNodeMaterial)).toBe(true);
    expect((parts[0]?.material as MeshStandardNodeMaterial).positionNode).toBeTruthy();
    expect((parts[1]?.material as MeshStandardNodeMaterial).positionNode).toBe(
      (parts[0]?.material as MeshStandardNodeMaterial).positionNode,
    );
    const bodyParts = parts[0]?.geometry.getAttribute('beePart');
    expect(bodyParts?.array).toContain(1); // Legs retain their vertex tag after merging.
    expect(bodyParts?.array).toContain(2); // Antennae have a separate animation.
    expect(parts[1]?.geometry.getAttribute('beePart').array).toContain(3); // Wings.

    // The drone has one opaque node more, its eyes, and moves by the same shader.
    const { drone } = models.parts;
    expect(drone.map((part) => part.material.name)).toEqual(['DroneBody', 'DroneWing']);
    expect(drone.map((part) => part.geometry.getAttribute('position').count)).toEqual([
      6 * boxVertices,
      3 * boxVertices,
    ]);
    expect((drone[0]?.material as MeshStandardNodeMaterial).positionNode).toBe(
      (parts[0]?.material as MeshStandardNodeMaterial).positionNode,
    );
  });

  it('paints only the mark of the queen, without a part of its own', () => {
    const { queen, worker } = createModels().parts;
    const [body, sheer] = queen;

    expect(queen.map((part) => part.material.name)).toEqual(['QueenBody', 'QueenWing']);
    expect(body?.geometry.getAttribute('beePart').array).toContain(4); // The dot of paint.
    expect(worker[0]?.geometry.getAttribute('beePart').array).not.toContain(4);
    const tints: Color[] = [];
    (body?.material as MeshStandardNodeMaterial).colorNode?.traverse((node) => {
      const { value } = node as unknown as { value?: unknown };
      if (value instanceof Color) tints.push(value);
    });
    expect(queenMarkColour(QUEEN_BIRTH_YEAR)).toBe('blue');
    expect(tints).toHaveLength(1);
    const [tint = new Color()] = tints;
    expect(tint.b).toBeGreaterThan(0.8);
    expect(tint.b).toBeGreaterThan(tint.r * 3);
    expect(tint.b).toBeGreaterThan(tint.g * 3);
    for (const part of [sheer, ...worker]) {
      expect((part?.material as MeshStandardNodeMaterial).colorNode).toBeNull();
    }
  });

  it.each(['worker', 'drone', 'queen'] as const)(
    'hides the sheer %s parts until textured',
    (type) => {
      const materials = createModels().parts[type].map((part) => part.material);
      expect(materials.map((material) => material.visible)).toEqual([true, false]);

      applyTextureSetsToMaterials(materials, new Map());
      expect(materials.map((material) => material.visible)).toEqual([true, false]);

      const maps = { basecolor: new Texture() };
      applyTextureSetsToMaterials(
        materials,
        new Map(materials.map((material) => [material.name, maps])),
      );
      expect(materials.map((material) => material.visible)).toEqual([true, true]);
    },
  );

  it('rejects a model without a documented node', () => {
    expect(() => createModels(WORKER_BEE_NODES.wings)).toThrow(/WorkerBee_Wings/);
    expect(() => createModels(DRONE_BEE_NODES.eyes)).toThrow(/DroneBee_Eyes/);
    expect(() => createModels(QUEEN_BEE_NODES.mark)).toThrow(/QueenBee_Mark/);
  });
});

describe('bee swarm', () => {
  it('stands each bee on the comb, back outwards, lifted by the cappings', () => {
    const model = createModels();
    const bee: BeePlacement = {
      type: 'worker',
      u: 0,
      v: 0,
      heading: 0,
      scale: 1,
      rise: 2,
      walk: { radius: 15, speed: 0.7, phase: 0 },
    };
    const mesh = createBeeSwarm([bee], model, 'brood', 'front').children[0] as InstancedMesh;

    const matrix = new Matrix4();
    mesh.getMatrixAt(0, matrix);
    const position = new Vector3().setFromMatrixPosition(matrix);
    expect(position.x).toBeCloseTo(millimetresToMetres(dimensions.comb.cellDepth + 2));
    expect(new Vector3(0, 1, 0).transformDirection(matrix).x).toBeCloseTo(1);
    // The body lies along the direction the domain calls heading 0.
    expect(new Vector3(0, 0, 1).transformDirection(matrix).z).toBeCloseTo(1);
    expect(mesh.castShadow).toBe(false);
    expect(mesh.frustumCulled).toBe(false);
    expect(mesh.geometry.getAttribute('beeMotion').array.slice(0, 4)).toEqual(
      new Float32Array([0, 0.7, 0.015, 1]),
    );
  });

  it('draws each kind of bee on the face with its own parts, and only those present', () => {
    const models = createModels();
    const worker: BeePlacement = {
      type: 'worker',
      u: 0,
      v: 0,
      heading: 0,
      scale: 1,
      rise: 0,
      walk: { radius: 0, speed: 0, phase: 0 },
    };
    const drone: BeePlacement = { ...worker, type: 'drone', u: 0.5 };
    const mixed = createBeeSwarm([worker, drone, worker], models, 'brood', 'front');
    const meshes = mixed.children as InstancedMesh[];

    expect(meshes.map((mesh) => mesh.count)).toEqual([2, 2, 1, 1]);
    expect(meshes.map((mesh) => mesh.material)).toEqual([
      ...models.parts.worker.map((part) => part.material),
      ...models.parts.drone.map((part) => part.material),
    ]);
    expect(meshes.every((mesh) => !mesh.castShadow && !mesh.frustumCulled)).toBe(true);
    // Without drones, as on many super faces, a face keeps its two draw calls.
    expect(createBeeSwarm([worker], models, 'super', 'front').children).toHaveLength(2);
    disposeBeeSwarm(mixed);
  });

  it('adds the queen and her court with four draw calls and moves them with the clock', () => {
    const models = createModels();
    const home = queenHome();
    const court = createQueenCourt(home);
    const swarm = createBeeSwarm([], models, 'brood', home.face, court);
    const meshes = swarm.children as InstancedMesh[];
    const count = court.members.length;

    expect(meshes.map((mesh) => mesh.count)).toEqual([count, count, 1, 1]);
    expect(meshes.every((mesh) => !mesh.castShadow && !mesh.frustumCulled)).toBe(true);

    const matrix = new Matrix4();
    const millimetre = millimetresToMetres(1);
    for (const seconds of [0, 7, court.period + 3]) {
      poseCourt(swarm, seconds);
      const stands = (mesh: InstancedMesh, index: number, pose: CourtPose): void => {
        mesh.getMatrixAt(index, matrix);
        const position = new Vector3().setFromMatrixPosition(matrix);
        expect(position.z / millimetre).toBeCloseTo(pose.x, 3);
        expect(position.y / millimetre).toBeCloseTo(pose.y, 3);
        const head = new Vector3(0, 0, 1).transformDirection(matrix);
        expect(head.z).toBeCloseTo(Math.cos(pose.heading), 4);
        expect(head.y).toBeCloseTo(-Math.sin(pose.heading), 4);
        const motion = mesh.geometry.getAttribute('beeMotion');
        expect(motion.getX(index)).toBeCloseTo(pose.heading, 4);
        // At or below minus one: the matrix, not a circular route, moves this bee.
        expect(motion.getZ(index)).toBeLessThanOrEqual(-1);
      };
      for (const mesh of meshes.slice(0, 2)) {
        court.members.forEach((member, index) =>
          stands(mesh, index, court.memberAt(member, seconds)),
        );
      }
      for (const mesh of meshes.slice(2)) stands(mesh, 0, court.queenAt(seconds));
    }
    disposeBeeSwarm(swarm);
  });

  it('sizes the steps of the queen and her court by how fast they walk', () => {
    const court = createQueenCourt(queenHome());
    const swarm = createBeeSwarm([], createModels(), 'brood', court.face, court);
    const [workers, , queen] = swarm.children as InstancedMesh[];
    const stepOf = (mesh: InstancedMesh | undefined, index: number): number =>
      -1 - (mesh?.geometry.getAttribute('beeMotion').getZ(index) ?? NaN);
    const walks = {
      queen: [] as { speed: number; step: number }[],
      court: [] as { speed: number; step: number }[],
    };
    for (let seconds = 0; seconds < 20; seconds += 0.25) {
      poseCourt(swarm, seconds);
      walks.queen.push({ speed: court.queenAt(seconds).speed, step: stepOf(queen, 0) });
      court.members.forEach((member, index) =>
        walks.court.push({
          speed: court.memberAt(member, seconds).speed,
          step: stepOf(workers, index),
        }),
      );
    }
    // Paused on a cell, her legs rest.
    expect(walks.queen[0]?.speed).toBe(0);
    expect(walks.queen[0]?.step).toBeCloseTo(0);
    for (const walk of Object.values(walks)) {
      walk.sort((one, other) => one.speed - other.speed);
      walk.slice(1).forEach(({ step }, index) => {
        expect(step).toBeGreaterThanOrEqual((walk[index]?.step ?? 0) - 1e-6);
      });
      expect(walk[0]?.step).toBeLessThan(0.3);
      expect(walk.at(-1)?.step).toBeCloseTo(1);
    }
    disposeBeeSwarm(swarm);
  });

  it('disposes private instance data without releasing shared model buffers', () => {
    const model = createModels();
    const bee: BeePlacement = {
      type: 'worker',
      u: 0,
      v: 0,
      heading: 0,
      scale: 1,
      rise: 0,
      walk: { radius: 0, speed: 0, phase: 0 },
    };
    const first = createBeeSwarm([bee], model, 'brood', 'front');
    const second = createBeeSwarm([bee], model, 'brood', 'back');
    const mesh = first.children[0] as InstancedMesh;
    const other = second.children[0] as InstancedMesh;
    const shared = model.parts.worker[0]?.geometry.getAttribute('position');
    expect(mesh.geometry.getAttribute('position')).toBe(shared);
    expect(other.geometry.getAttribute('position')).toBe(shared);

    disposeBeeSwarm(first);
    expect(mesh.geometry.getAttribute('position')).toBeUndefined();
    expect(mesh.geometry.getIndex()).toBeNull();
    expect(other.geometry.getAttribute('position')).toBe(shared);
    expect(model.parts.worker[0]?.geometry.getAttribute('position')).toBe(shared);
    disposeBeeSwarm(second);
  });
});
