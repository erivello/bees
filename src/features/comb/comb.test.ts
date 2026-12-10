import { describe, expect, it } from 'vitest';
import { InstancedMesh, Mesh } from 'three';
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
