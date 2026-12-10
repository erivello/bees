import { describe, expect, it } from 'vitest';
import { InstancedMesh, Mesh } from 'three';
import { CELL_CONTENTS } from '../../domain/comb';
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

  it('shows the comb of every one of the ten brood frames', () => {
    for (let frameNumber = 1; frameNumber <= 10; frameNumber += 1) {
      const comb = createComb(frameNumber);
      const cellMeshes: InstancedMesh[] = [];
      comb.group.traverse((child) => {
        if (child instanceof InstancedMesh) {
          cellMeshes.push(child);
        }
      });

      expect(cellMeshes.length, `frame ${frameNumber}`).toBeGreaterThan(0);
      expect(comb.group.getObjectByName('Comb_front')).toBeDefined();
      expect(comb.group.getObjectByName('Comb_back')).toBeDefined();

      comb.dispose();
    }
  });
});
