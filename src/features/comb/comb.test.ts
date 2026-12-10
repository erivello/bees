import { describe, expect, it } from 'vitest';
import { InstancedMesh, Mesh, type Material } from 'three';
import { skipsScreenSpaceAO } from '../environment/screen-space-ao';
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
    expect(instanced.length).toBeLessThanOrEqual(6);
    expect(singles).toHaveLength(0);
    for (const mesh of instanced) {
      expect(mesh.count).toBeGreaterThan(100);
    }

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
});
