import { describe, expect, it, vi } from 'vitest';
import {
  BufferGeometry,
  Group,
  InstancedMesh,
  Mesh,
  Vector3,
  type Material,
  type Object3D,
} from 'three';
import { broodComb, CELL_CONTENTS, springFrameRole } from '../../domain/comb';
import { dimensions, millimetresToMetres } from '../../domain/dimensions';
import { skipsScreenSpaceAO } from '../environment/screen-space-ao';
import { createComb, createIncrementalComb, createSuperComb } from './comb';

/** The cells a comb face draws right now. */
function drawnCells(face: Object3D | undefined): number {
  let cells = 0;
  face?.traverseVisible((child) => {
    if (child instanceof InstancedMesh) cells += child.count;
  });
  return cells;
}

describe('instanced comb rendering', () => {
  it('stops at a face boundary and caps meshes and instances for every frame number', () => {
    for (const kind of ['brood', 'super'] as const) {
      const last =
        kind === 'brood' ? dimensions.broodBox.frameCount : dimensions.superBox.frameCount;
      for (let number = 1; number <= last; number += 1) {
        const comb = createIncrementalComb(kind, number, 'medium');
        const first = comb.group.getObjectByName('Comb_front') as Group;
        const other = comb.group.getObjectByName('Comb_back') as Group;
        let draws = 0;
        while (!comb.firstFaceReady) {
          const before = first.children.length;
          comb.prepareStep();
          const added = first.children.slice(before) as InstancedMesh[];
          expect(added.length).toBeLessThanOrEqual(2);
          expect(added.reduce((total, mesh) => total + mesh.count, 0)).toBeLessThanOrEqual(1600);
          expect(other.children).toHaveLength(0);
          draws += 1;
          expect(draws).toBeLessThanOrEqual(12);
        }
        expect(draws).toBeGreaterThan(1);
        let finished = false;
        let hiddenDraws = 0;
        while (!finished) {
          const before = other.children.length;
          finished = comb.prepareStep(1);
          const added = other.children.slice(before) as InstancedMesh[];
          expect(added.length).toBeLessThanOrEqual(1);
          expect(added.reduce((total, mesh) => total + mesh.count, 0)).toBeLessThanOrEqual(800);
          hiddenDraws += 1;
          expect(hiddenDraws).toBeLessThan(30);
        }
        expect(other.children.length).toBeGreaterThan(0);
        comb.dispose();
      }
    }
  });

  it('never begins the other face in the same step as the last first-face mesh', () => {
    for (const [kind, number] of [
      ['brood', 4],
      ['brood', 1],
      ['super', 5],
    ] as const) {
      const reference = kind === 'brood' ? createComb(number) : createSuperComb(number);
      const expected = (reference.group.getObjectByName('Comb_front') as Group).children.length;
      reference.dispose();
      const comb = createIncrementalComb(kind, number, 'medium');
      const first = comb.group.getObjectByName('Comb_front') as Group;
      const other = comb.group.getObjectByName('Comb_back') as Group;
      for (let step = 0; first.children.length < expected - 1; step += 1) {
        expect(step).toBeLessThan(30);
        comb.prepareStep(1);
      }
      comb.prepareStep(2);
      expect(first.children).toHaveLength(expected);
      expect(other.children).toHaveLength(0);
      comb.dispose();
    }
  });

  it('bounds each preparation step and completes both faces before a turn', () => {
    const comb = createIncrementalComb('brood', 5, 'medium');
    expect(comb.group.getObjectByName('Comb_empty_front')).toBeUndefined();
    let steps = 0;
    while (!comb.prepareStep()) {
      steps += 1;
      expect(steps).toBeLessThan(50);
    }
    expect(steps).toBeGreaterThan(2);
    expect(comb.group.getObjectByName('Comb_empty_back')).toBeInstanceOf(InstancedMesh);
    comb.dispose();
  });

  it('keeps independent instance buffers for concurrent combs and frees partial builds', () => {
    const first = createIncrementalComb('brood', 4, 'medium');
    const second = createIncrementalComb('brood', 5, 'medium');
    const superComb = createIncrementalComb('super', 2, 'minimum');
    for (let step = 0; step < 4; step += 1) first.prepareStep();
    first.dispose();
    expect(first.prepareStep()).toBe(false);
    while (!second.prepareStep()) {
      /* drain */
    }
    while (!superComb.prepareStep()) {
      /* drain */
    }
    const a = second.group.getObjectByName('Comb_empty_front') as InstancedMesh;
    const b = superComb.group.getObjectByName('Comb_empty_front') as InstancedMesh;
    expect(a.instanceMatrix).not.toBe(b.instanceMatrix);
    expect(a.count).toBeGreaterThan(0);
    second.dispose();
    expect(b.geometry.getAttribute('position').count).toBeGreaterThan(0);
    superComb.dispose();
  });

  it('disposes every owned geometry and instance buffer, including an interrupted build', () => {
    const first = createIncrementalComb('brood', 4, 'medium');
    const second = createComb(5, 'medium');
    for (let step = 0; step < 4; step += 1) first.prepareStep();
    const tracked = (comb: ReturnType<typeof createComb>) => {
      const meshes: InstancedMesh[] = [];
      const geometries = new Set<InstancedMesh['geometry']>();
      const events: string[] = [];
      comb.group.traverse((child) => {
        if (!(child instanceof InstancedMesh)) return;
        meshes.push(child);
        child.addEventListener('dispose', () => events.push('instance'));
        if (!geometries.has(child.geometry)) {
          geometries.add(child.geometry);
          child.geometry.addEventListener('dispose', () => events.push('geometry'));
        }
      });
      return { meshes, geometries, events };
    };
    const partial = tracked(first);
    const live = tracked(second);
    expect(partial.meshes.length).toBeGreaterThan(0);
    expect(partial.meshes.length).toBeLessThan(live.meshes.length);
    const disposedGeometry = vi.spyOn(BufferGeometry.prototype, 'dispose');
    first.dispose();
    expect(partial.events.filter((event) => event === 'instance')).toHaveLength(
      partial.meshes.length,
    );
    expect(partial.events.filter((event) => event === 'geometry')).toHaveLength(
      partial.geometries.size,
    );
    // The first step also built geometries whose meshes have not been added yet.
    expect(disposedGeometry).toHaveBeenCalledTimes(
      new Set([...broodComb(4, 'front').cells, ...broodComb(4, 'back').cells]).size,
    );
    expect(live.events).toHaveLength(0);
    second.dispose();
    expect(live.events.filter((event) => event === 'instance')).toHaveLength(live.meshes.length);
    expect(live.events.filter((event) => event === 'geometry')).toHaveLength(live.geometries.size);
    disposedGeometry.mockRestore();
  });

  it('builds both faces as instanced cells, never one mesh per cell (ADR 0005)', () => {
    const comb = createComb(5);
    const instanced: InstancedMesh[] = [];
    const singles: Mesh[] = [];

    comb.group.traverse((child) => {
      if (child instanceof InstancedMesh) {
        instanced.push(child);
      } else if (child instanceof Mesh) {
        singles.push(child);
      }
    });

    expect(instanced.length).toBeGreaterThan(0);
    // Large buckets are split into bounded chunks, never per-cell meshes.
    expect(instanced.length).toBeLessThanOrEqual(CELL_CONTENTS.length * 2 + 10);
    expect(singles).toHaveLength(0);
    for (const mesh of instanced) {
      expect(mesh.count).toBeGreaterThan(0);
      expect(mesh.count).toBeLessThanOrEqual(800);
    }
    expect(instanced.reduce((total, mesh) => total + mesh.count, 0)).toBe(
      broodComb(5, 'front').cells.length + broodComb(5, 'back').cells.length,
    );

    comb.dispose();
  });

  it('shares one material per content between combs and never frees it with a comb', () => {
    const first = createComb(4);
    const second = createComb(5);
    const materialOf = (
      comb: ReturnType<typeof createComb>,
      name: string,
    ): Material | undefined => {
      const mesh = comb.group.getObjectByName(name);
      return mesh instanceof InstancedMesh && !Array.isArray(mesh.material)
        ? mesh.material
        : undefined;
    };

    const firstEmpty = materialOf(first, 'Comb_empty_front');
    const secondEmpty = materialOf(second, 'Comb_empty_front');
    expect(firstEmpty).toBeDefined();
    // The program is shared across combs, so a lift never compiles it again.
    expect(secondEmpty).toBe(firstEmpty);

    let disposed = false;
    firstEmpty?.addEventListener('dispose', () => {
      disposed = true;
    });
    first.dispose();
    expect(disposed).toBe(false);
    expect(materialOf(second, 'Comb_empty_front')).toBe(firstEmpty);

    second.dispose();
  });

  it('draws the face toward the camera and only the edge of the other', () => {
    const comb = createComb(5);
    const front = comb.group.getObjectByName('Comb_front');
    const back = comb.group.getObjectByName('Comb_back');
    const { columns, rows } = broodComb(5, 'front');
    const all = columns * rows;
    const edge = 2 * (columns + rows) - 4;
    expect(edge / all).toBeLessThan(0.1);

    comb.updateFacing(new Vector3(10, 0, 0));
    expect(drawnCells(front)).toBe(all);
    expect(drawnCells(back)).toBe(edge);

    comb.updateFacing(new Vector3(-10, 0, 0));
    expect(drawnCells(front)).toBe(edge);
    expect(drawnCells(back)).toBe(all);

    comb.dispose();
  });

  it('keeps every comb material out of the High-tier GTAO, which would turn the cells black', () => {
    const comb = createComb(5);
    const materials: Material[] = [];

    comb.group.traverse((child) => {
      if (child instanceof InstancedMesh) {
        materials.push(...(Array.isArray(child.material) ? child.material : [child.material]));
      }
    });

    expect(materials.length).toBeGreaterThan(0);
    for (const material of materials) {
      expect(skipsScreenSpaceAO(material)).toBe(true);
    }

    comb.dispose();
  });

  it('winds every cell triangle the way its normals point, so the sun lights the comb', () => {
    // A triangle wound against its normals is lit as if it faced away from
    // the light: the comb showed only the sky and grass fill, dull and green.
    for (const frameNumber of [1, 2, 5]) {
      const comb = createComb(frameNumber);
      const a = new Vector3();
      const b = new Vector3();
      const c = new Vector3();
      const normal = new Vector3();

      comb.group.traverse((child) => {
        if (!(child instanceof InstancedMesh)) {
          return;
        }
        const positions = child.geometry.getAttribute('position');
        const normals = child.geometry.getAttribute('normal');
        const index = child.geometry.getIndex();
        expect(index).not.toBeNull();
        for (let start = 0; start < (index?.count ?? 0); start += 3) {
          const [first, second, third] = [0, 1, 2].map(
            (corner) => index?.getX(start + corner) ?? 0,
          );
          a.fromBufferAttribute(positions, first ?? 0);
          b.fromBufferAttribute(positions, second ?? 0).sub(a);
          c.fromBufferAttribute(positions, third ?? 0).sub(a);
          const winding = b.cross(c);
          normal
            .fromBufferAttribute(normals, first ?? 0)
            .add(new Vector3().fromBufferAttribute(normals, second ?? 0))
            .add(new Vector3().fromBufferAttribute(normals, third ?? 0));
          expect(winding.dot(normal), `${child.name} triangle ${start / 3}`).toBeGreaterThanOrEqual(
            0,
          );
        }
      });

      comb.dispose();
    }
  });

  it('shares the vertices of each cell and leaves out triangles nobody can see (R16)', () => {
    const comb = createComb(4, 'medium');
    const empty = comb.group.getObjectByName('Comb_empty_front') as InstancedMesh;
    // Six walls of four corners each plus a hexagonal floor of six.
    expect(empty.geometry.getAttribute('position').count).toBe(6 * 4 + 6);
    expect(empty.geometry.getIndex()?.count).toBe((6 * 2 + 4) * 3);

    comb.group.traverse((child) => {
      if (!(child instanceof InstancedMesh)) return;
      const index = child.geometry.getIndex();
      for (let start = 0; start < (index?.count ?? 0); start += 3) {
        const corners = new Set([0, 1, 2].map((corner) => index?.getX(start + corner)));
        expect(corners.size, child.name).toBe(3);
      }
    });
    comb.dispose();
  });

  it('turns the cell walls towards the inside of the cell, where they are seen', () => {
    const comb = createComb(5);
    const empty = comb.group.getObjectByName('Comb_empty_front');
    expect(empty).toBeInstanceOf(InstancedMesh);
    if (!(empty instanceof InstancedMesh)) {
      return;
    }
    const positions = empty.geometry.getAttribute('position');
    const normals = empty.geometry.getAttribute('normal');
    const point = new Vector3();
    const normal = new Vector3();
    let walls = 0;
    for (let index = 0; index < positions.count; index += 1) {
      normal.fromBufferAttribute(normals, index);
      if (Math.abs(normal.x) > 0.5) {
        continue; // the cell floor
      }
      point.fromBufferAttribute(positions, index);
      // Pointing back towards the cell's axis (x) means against its own offset.
      expect(normal.y * point.y + normal.z * point.z).toBeLessThan(0);
      walls += 1;
    }
    expect(walls).toBeGreaterThan(0);

    comb.dispose();
  });

  it('keeps the two comb faces apart on either side of the midrib', () => {
    const comb = createComb(4);
    const front = comb.group.getObjectByName('Comb_front');
    const back = comb.group.getObjectByName('Comb_back');

    expect(front).toBeDefined();
    expect(back).toBeDefined();
    expect(front?.position.x).toBeGreaterThan(0);
    expect(back?.position.x).toBeLessThan(0);

    comb.dispose();
  });

  it('draws eggs, larvae, pollen and nectar inside the open cells (R5.a)', () => {
    const comb = createComb(5);

    for (const name of [
      'Comb_egg_front',
      'Comb_youngLarva_front',
      'Comb_matureLarva_front',
      'Comb_pollenAmber_front',
      'Comb_pollenOlive_front',
      'Comb_pollenRust_front',
      'Comb_nectar_front',
    ]) {
      expect(comb.group.getObjectByName(name), name).toBeDefined();
    }

    comb.dispose();
  });

  it('raises flat cappings, domes drone cappings and hangs queen cups proud (R2.c, R5.a)', () => {
    const comb = createComb(5);
    const capped = comb.group.getObjectByName('Comb_cappedBrood_front') as
      InstancedMesh | undefined;
    const drone = comb.group.getObjectByName('Comb_droneBrood_front') as InstancedMesh | undefined;
    const cup = comb.group.getObjectByName('Comb_queenCup_front') as InstancedMesh | undefined;

    expect(capped).toBeDefined();
    expect(drone).toBeDefined();
    expect(cup).toBeDefined();

    const opening = millimetresToMetres(dimensions.comb.cellDepth);
    // Worker brood and honey caps rise past the opening, drone domes rise further.
    expect(maxAlongX(capped)).toBeGreaterThan(opening);
    expect(maxAlongX(drone)).toBeGreaterThan(maxAlongX(capped));
    // The cup stands proud of the comb face instead of sinking into it.
    expect(maxAlongX(cup)).toBeGreaterThan(
      opening + millimetresToMetres(dimensions.comb.queenCupDepth) * 0.8,
    );
    // Drone brood is built on the larger drone cells.
    expect(zExtent(drone)).toBeGreaterThan(zExtent(capped));

    comb.dispose();
  });

  it('keeps 3D cell depth at Minimum on the WebGL 2 fallback (R6.a)', () => {
    const comb = createComb(5, 'minimum');
    const empty = comb.group.getObjectByName('Comb_empty_front') as InstancedMesh | undefined;
    const egg = comb.group.getObjectByName('Comb_egg_front') as InstancedMesh | undefined;

    expect(empty).toBeDefined();
    expect(egg).toBeDefined();

    // The six walls still run the full cell depth: the cells are not flat.
    const depth = millimetresToMetres(dimensions.comb.cellDepth);
    expect(maxAlongX(empty) - minAlongX(empty)).toBeCloseTo(depth, 9);
    const normals = empty?.geometry.getAttribute('normal');
    let wallVertices = 0;
    if (normals) {
      for (let index = 0; index < normals.count; index += 1) {
        if (Math.abs(normals.getX(index)) <= 0.5) {
          wallVertices += 1;
        }
      }
    }
    expect(wallVertices).toBeGreaterThan(0);

    // The contents are still real 3D shapes, just coarser.
    expect(xExtent(egg)).toBeGreaterThan(0);
    expect(zExtent(egg)).toBeGreaterThan(0);

    comb.dispose();
  });

  it('shows eggs and larvae with a real surface on every tier (R6)', () => {
    for (const tier of ['high', 'medium', 'low', 'minimum'] as const) {
      const comb = createComb(4, tier);
      const empty = surfaceArea(comb.group.getObjectByName('Comb_empty_front'));
      for (const content of ['egg', 'youngLarva', 'matureLarva']) {
        const area = surfaceArea(comb.group.getObjectByName(`Comb_${content}_front`));
        expect(area, `${content} at ${tier}`).toBeGreaterThan(empty * 1.001);
      }
      comb.dispose();
    }
  });

  it('coarsens the contents on the lower tiers but keeps the cell walls (R6)', () => {
    const high = createComb(5, 'high');
    const minimum = createComb(5, 'minimum');
    const vertexCount = (comb: ReturnType<typeof createComb>, name: string): number => {
      const mesh = comb.group.getObjectByName(name) as InstancedMesh | undefined;
      return mesh?.geometry.getAttribute('position').count ?? 0;
    };

    expect(vertexCount(minimum, 'Comb_matureLarva_front')).toBeLessThan(
      vertexCount(high, 'Comb_matureLarva_front'),
    );
    // The walls and floors are identical at every tier, so the cells keep depth.
    expect(vertexCount(minimum, 'Comb_empty_front')).toBe(vertexCount(high, 'Comb_empty_front'));

    high.dispose();
    minimum.dispose();
  });

  it('colours the wax by comb age, new side comb lighter than old brood (R7)', () => {
    const side = createComb(1);
    const oldBrood = createComb(5);
    const newWax = side.group.getObjectByName('Comb_empty_front') as InstancedMesh | undefined;
    const oldWax = oldBrood.group.getObjectByName('Comb_empty_front') as InstancedMesh | undefined;

    expect(newWax).toBeDefined();
    expect(oldWax).toBeDefined();
    // New comb on the side frames is near white, the old brood wax brown.
    expect(averageColour(newWax)).toBeGreaterThan(averageColour(oldWax));

    side.dispose();
    oldBrood.dispose();
  });

  it('lays out side / stores / six brood / stores / side across the ten frames', () => {
    const broodContents = [
      'egg',
      'youngLarva',
      'matureLarva',
      'cappedBrood',
      'droneBrood',
      'queenCup',
      'pollenAmber',
      'pollenOlive',
      'pollenRust',
      'nectar',
      'honey',
    ] as const;
    const noBrood = [
      'egg',
      'youngLarva',
      'matureLarva',
      'cappedBrood',
      'droneBrood',
      'queenCup',
      'nectar',
    ] as const;

    for (let frameNumber = 1; frameNumber <= dimensions.broodBox.frameCount; frameNumber += 1) {
      const role = springFrameRole(frameNumber);
      const comb = createComb(frameNumber);

      for (const face of ['front', 'back'] as const) {
        const has = (content: string): boolean =>
          comb.group.getObjectByName(`Comb_${content}_${face}`) !== undefined;

        expect(has('empty'), `frame ${frameNumber} ${face} needs cells`).toBe(true);

        if (role === 'side') {
          expect(has('honey'), `side frame ${frameNumber} must stay empty`).toBe(false);
          expect(has('cappedBrood')).toBe(false);
          expect(has('undrawnFoundation'), `side frame ${frameNumber} partly drawn`).toBe(true);
        } else if (role === 'stores') {
          expect(has('honey'), `stores frame ${frameNumber} stores honey`).toBe(true);
          for (const content of noBrood) {
            expect(has(content), `stores frame ${frameNumber} has no ${content}`).toBe(false);
          }
        } else {
          for (const content of broodContents) {
            expect(has(content), `brood frame ${frameNumber} ${face} misses ${content}`).toBe(true);
          }
        }
      }

      comb.dispose();
    }
  });
});

describe('instanced super comb rendering', () => {
  it('draws the super comb as instanced cells with nectar and honey, never brood (R3)', () => {
    const comb = createSuperComb(5);
    const instanced: InstancedMesh[] = [];
    const singles: Mesh[] = [];

    comb.group.traverse((child) => {
      if (child instanceof InstancedMesh) {
        instanced.push(child);
      } else if (child instanceof Mesh) {
        singles.push(child);
      }
    });

    expect(instanced.length).toBeGreaterThan(0);
    expect(instanced.length).toBeLessThanOrEqual(CELL_CONTENTS.length * 2);
    expect(singles).toHaveLength(0);

    for (const face of ['front', 'back'] as const) {
      const has = (content: string): boolean =>
        comb.group.getObjectByName(`Comb_${content}_${face}`) !== undefined;

      expect(has('empty'), `super comb ${face} has cells`).toBe(true);
      expect(has('nectar'), `super comb ${face} has fresh nectar`).toBe(true);
      expect(has('honey'), `super comb ${face} has capped honey`).toBe(true);
      for (const brood of [
        'egg',
        'youngLarva',
        'matureLarva',
        'cappedBrood',
        'droneBrood',
        'queenCup',
        'undrawnFoundation',
      ]) {
        expect(has(brood), `super comb ${face} has no ${brood}`).toBe(false);
      }
    }

    comb.dispose();
  });
});
function averageColour(mesh: InstancedMesh | undefined): number {
  const colours = mesh?.geometry.getAttribute('color');
  if (!colours) {
    return 0;
  }
  let total = 0;
  for (let index = 0; index < colours.count; index += 1) {
    total += colours.getX(index) + colours.getY(index) + colours.getZ(index);
  }
  return total / colours.count;
}

function maxAlongX(mesh: InstancedMesh | undefined): number {
  const positions = mesh?.geometry.getAttribute('position');
  let max = Number.NEGATIVE_INFINITY;
  if (!positions) {
    return max;
  }
  for (let index = 0; index < positions.count; index += 1) {
    max = Math.max(max, positions.getX(index));
  }
  return max;
}

function minAlongX(mesh: InstancedMesh | undefined): number {
  const positions = mesh?.geometry.getAttribute('position');
  let min = Number.POSITIVE_INFINITY;
  if (!positions) {
    return min;
  }
  for (let index = 0; index < positions.count; index += 1) {
    min = Math.min(min, positions.getX(index));
  }
  return min;
}

function xExtent(mesh: InstancedMesh | undefined): number {
  return maxAlongX(mesh) - minAlongX(mesh);
}

function zExtent(mesh: InstancedMesh | undefined): number {
  const positions = mesh?.geometry.getAttribute('position');
  if (!positions) {
    return 0;
  }
  let min = Number.POSITIVE_INFINITY;
  let max = Number.NEGATIVE_INFINITY;
  for (let index = 0; index < positions.count; index += 1) {
    const z = positions.getZ(index);
    min = Math.min(min, z);
    max = Math.max(max, z);
  }
  return max - min;
}

/** The total area of one cell's triangles: a collapsed shape adds none. */
function surfaceArea(object: unknown): number {
  if (!(object instanceof InstancedMesh)) return 0;
  const geometry = object.geometry.index ? object.geometry.toNonIndexed() : object.geometry;
  const positions = geometry.getAttribute('position');
  const [a, b, c] = [new Vector3(), new Vector3(), new Vector3()];
  let area = 0;
  for (let start = 0; start < positions.count; start += 3) {
    a.fromBufferAttribute(positions, start);
    b.fromBufferAttribute(positions, start + 1).sub(a);
    c.fromBufferAttribute(positions, start + 2).sub(a);
    area += b.cross(c).length() / 2;
  }
  return area;
}
