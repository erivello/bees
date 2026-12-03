import { beforeEach, describe, expect, it } from 'vitest';
import { BoxGeometry, Group, Mesh, MeshBasicMaterial, PerspectiveCamera } from 'three';
import { advanceAnimationTime, resetAnimationTime } from '../../../tests/support/gsap-clock';
import { createHiveInspection, type HiveInspection } from './inspection';
import type { LoadedHive } from './hive';

type PointerListener = (event: PointerEvent) => void;

interface Harness {
  inspection: HiveInspection;
  roof: Group;
  fire(type: 'pointerdown' | 'pointerup' | 'pointercancel', event: PointerEvent): void;
}

function pointer(overrides: Partial<PointerEvent>): PointerEvent {
  return {
    isPrimary: true,
    button: 0,
    pointerId: 1,
    clientX: 400,
    clientY: 300,
    ...overrides,
  } as PointerEvent;
}

function createHarness(): Harness {
  const roof = new Group();
  roof.name = 'RemovableRoof';
  roof.userData.component = 'roof';

  const mesh = new Mesh(new BoxGeometry(1, 1, 1), new MeshBasicMaterial());
  mesh.position.set(0, 1, 0);
  roof.add(mesh);

  const empty = (component: string): Group => {
    const group = new Group();
    group.userData.component = component;
    return group;
  };

  const innerCover = empty('innerCover');
  const superComponent = empty('super');
  const queenExcluder = empty('queenExcluder');

  const root = new Group();
  root.add(roof, innerCover, superComponent, queenExcluder);

  const zero = { x: 0, y: 0, z: 0 };
  const hive: LoadedHive = {
    root,
    removable: { roof, innerCover, super: superComponent, queenExcluder },
    installed: { roof: zero, innerCover: zero, super: zero, queenExcluder: zero },
  };

  const camera = new PerspectiveCamera(45, 800 / 600, 0.1, 100);
  camera.position.set(0, 1, 5);
  camera.lookAt(0, 1, 0);
  camera.updateMatrixWorld(true);
  root.updateMatrixWorld(true);

  const listeners = new Map<string, PointerListener>();
  const domElement = {
    getBoundingClientRect: () => ({ left: 0, top: 0, width: 800, height: 600 }),
    addEventListener: (type: string, listener: PointerListener) => listeners.set(type, listener),
    removeEventListener: (type: string) => listeners.delete(type),
  } as unknown as HTMLElement;

  const inspection = createHiveInspection(hive, camera, domElement);

  return {
    inspection,
    roof,
    fire(type, event): void {
      listeners.get(type)?.(event);
    },
  };
}

beforeEach(resetAnimationTime);

describe('hive inspection input', () => {
  it('moves the roof after a primary left tap', () => {
    const { inspection, roof, fire } = createHarness();

    fire('pointerdown', pointer({}));
    fire('pointerup', pointer({}));
    advanceAnimationTime(1);

    expect(roof.position.x).toBeLessThan(0);
    expect(inspection.isAnimating).toBe(false);
  });

  it('lifts the component in an arc and reports the running animation', () => {
    const { inspection, roof, fire } = createHarness();

    fire('pointerdown', pointer({}));
    fire('pointerup', pointer({}));
    expect(inspection.isAnimating).toBe(true);

    advanceAnimationTime(0.3);

    expect(roof.position.x).toBeLessThan(0);
    expect(roof.position.y).toBeGreaterThan(0);
  });

  it('cancels a pending tap when a second finger touches down', () => {
    const { inspection, roof, fire } = createHarness();

    fire('pointerdown', pointer({ pointerId: 1 }));
    fire('pointerdown', pointer({ pointerId: 2, isPrimary: false }));
    fire('pointerup', pointer({ pointerId: 1 }));
    advanceAnimationTime(1);

    expect(roof.position.x).toBeCloseTo(0, 9);
    expect(inspection.isAnimating).toBe(false);
  });

  it('ignores mouse buttons other than the primary one', () => {
    const { inspection, roof, fire } = createHarness();

    fire('pointerdown', pointer({ button: 2 }));
    fire('pointerup', pointer({ button: 2 }));
    advanceAnimationTime(1);

    expect(roof.position.x).toBeCloseTo(0, 9);
    expect(inspection.isAnimating).toBe(false);
  });

  it('ignores a press that turns into a drag', () => {
    const { inspection, roof, fire } = createHarness();

    fire('pointerdown', pointer({ clientX: 400 }));
    fire('pointerup', pointer({ clientX: 500 }));
    advanceAnimationTime(1);

    expect(roof.position.x).toBeCloseTo(0, 9);
    expect(inspection.isAnimating).toBe(false);
  });
});
