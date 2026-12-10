import { describe, expect, it } from 'vitest';
import { InstancedMesh, Mesh } from 'three';
import { CELL_CONTENTS, springFrameRole } from '../../domain/comb';
import { dimensions } from '../../domain/dimensions';
import { createComb } from './comb';

describe('instanced comb rendering', () => {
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
    // One draw call per content per face, never one per cell.
    expect(instanced.length).toBeLessThanOrEqual(CELL_CONTENTS.length * 2);
    expect(singles).toHaveLength(0);
    for (const mesh of instanced) {
      expect(mesh.count).toBeGreaterThan(0);
    }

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

  it('raises flat cappings over worker brood and domes drone cappings (R5.a)', () => {
    const comb = createComb(5);
    const capped = comb.group.getObjectByName('Comb_cappedBrood_front') as
      InstancedMesh | undefined;
    const drone = comb.group.getObjectByName('Comb_droneBrood_front') as InstancedMesh | undefined;

    expect(capped).toBeDefined();
    expect(drone).toBeDefined();
    // A drone capping rises further from the opening than a flat worker cap.
    expect(maxAlongX(drone)).toBeGreaterThan(maxAlongX(capped));

    comb.dispose();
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
