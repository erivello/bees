import { beforeEach, describe, expect, it } from 'vitest';
import { BoxGeometry, Group, Mesh, MeshBasicMaterial, PerspectiveCamera } from 'three';
import { advanceAnimationTime, resetAnimationTime } from '../../../tests/support/gsap-clock';
import { dimensions, millimetresToMetres } from '../../domain/dimensions';
import { TRAY_NODES } from '../../domain/model-contract';
import { createSlidingTray, type SlidingTray } from './sliding-tray';

type PointerListener = (event: PointerEvent) => void;

interface Harness {
  tray: SlidingTray;
  trayGroup: Group;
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

function createHarness(
  blocked = false,
  canInteract: () => boolean = () => true,
  occluder?: Group,
): Harness {
  const trayGroup = new Group();
  trayGroup.name = TRAY_NODES.root;

  const trayMesh = new Mesh(new BoxGeometry(1, 1, 1), new MeshBasicMaterial());
  trayGroup.add(trayMesh);

  const root = new Group();
  root.add(trayGroup);

  if (blocked) {
    const blocker = new Mesh(new BoxGeometry(4, 4, 0.2), new MeshBasicMaterial());
    blocker.position.set(0, 0, 1);
    root.add(blocker);
  }

  const camera = new PerspectiveCamera(45, 800 / 600, 0.1, 100);
  camera.position.set(0, 0, 5);
  camera.lookAt(0, 0, 0);
  camera.updateMatrixWorld(true);
  root.updateMatrixWorld(true);

  const listeners = new Map<string, PointerListener>();
  const domElement = {
    getBoundingClientRect: () => ({ left: 0, top: 0, width: 800, height: 600 }),
    addEventListener: (type: string, listener: PointerListener) => listeners.set(type, listener),
    removeEventListener: (type: string) => listeners.delete(type),
  } as unknown as HTMLElement;

  const tray = createSlidingTray(root, camera, domElement, {
    canInteract,
    pickRoots: occluder ? [root, occluder] : [root],
  });

  return {
    tray,
    trayGroup,
    fire(type, event): void {
      listeners.get(type)?.(event);
    },
  };
}

function durationSeconds(): number {
  return 0.6;
}

function openDistance(): number {
  return millimetresToMetres(dimensions.bottomBoard.traySlideDistance);
}

beforeEach(resetAnimationTime);

describe('sliding tray input', () => {
  it('pulls the tray out after a tap and eases it back in on the next tap', () => {
    const { tray, trayGroup, fire } = createHarness();

    fire('pointerdown', pointer({}));
    fire('pointerup', pointer({}));
    expect(tray.isAnimating).toBe(true);

    advanceAnimationTime(durationSeconds() / 2);
    expect(trayGroup.position.z).toBeLessThan(0);
    expect(trayGroup.position.z).toBeGreaterThan(-openDistance());

    advanceAnimationTime(durationSeconds());
    expect(trayGroup.position.z).toBeCloseTo(-openDistance(), 9);
    expect(tray.isAnimating).toBe(false);

    fire('pointerdown', pointer({}));
    fire('pointerup', pointer({}));
    advanceAnimationTime(durationSeconds());

    expect(trayGroup.position.z).toBeCloseTo(0, 9);
    expect(tray.isAnimating).toBe(false);
  });

  it('reverses a slide from wherever it got to', () => {
    const { trayGroup, fire } = createHarness();

    fire('pointerdown', pointer({}));
    fire('pointerup', pointer({}));
    advanceAnimationTime(durationSeconds() / 2);
    const halfway = trayGroup.position.z;

    fire('pointerdown', pointer({}));
    fire('pointerup', pointer({}));
    advanceAnimationTime(durationSeconds() / 2);

    expect(trayGroup.position.z).toBeLessThan(0);
    expect(trayGroup.position.z).toBeGreaterThan(halfway);
  });

  it('stops a running slide when disposed', () => {
    const { tray, trayGroup, fire } = createHarness();

    fire('pointerdown', pointer({}));
    fire('pointerup', pointer({}));
    advanceAnimationTime(durationSeconds() / 2);
    const position = trayGroup.position.z;

    tray.dispose();
    advanceAnimationTime(durationSeconds());

    expect(trayGroup.position.z).toBeCloseTo(position, 9);
    expect(tray.isAnimating).toBe(false);
  });

  it('cancels a pending tap when a second finger touches down', () => {
    const { tray, trayGroup, fire } = createHarness();

    fire('pointerdown', pointer({ pointerId: 1 }));
    fire('pointerdown', pointer({ pointerId: 2, isPrimary: false }));
    fire('pointerup', pointer({ pointerId: 1 }));
    advanceAnimationTime(durationSeconds());

    expect(trayGroup.position.z).toBeCloseTo(0, 9);
    expect(tray.isAnimating).toBe(false);
  });

  it('ignores mouse buttons other than the primary one', () => {
    const { tray, trayGroup, fire } = createHarness();

    fire('pointerdown', pointer({ button: 2 }));
    fire('pointerup', pointer({ button: 2 }));
    advanceAnimationTime(durationSeconds());

    expect(trayGroup.position.z).toBeCloseTo(0, 9);
    expect(tray.isAnimating).toBe(false);
  });

  it('ignores a press that turns into a drag', () => {
    const { tray, trayGroup, fire } = createHarness();

    fire('pointerdown', pointer({ clientX: 400 }));
    fire('pointerup', pointer({ clientX: 500 }));
    advanceAnimationTime(durationSeconds());

    expect(trayGroup.position.z).toBeCloseTo(0, 9);
    expect(tray.isAnimating).toBe(false);
  });

  it('ignores taps while interaction is disabled', () => {
    let allowed = false;
    const { tray, trayGroup, fire } = createHarness(false, () => allowed);

    fire('pointerdown', pointer({}));
    fire('pointerup', pointer({}));
    advanceAnimationTime(durationSeconds());
    expect(trayGroup.position.z).toBeCloseTo(0, 9);
    expect(tray.isAnimating).toBe(false);

    allowed = true;
    fire('pointerdown', pointer({}));
    fire('pointerup', pointer({}));
    expect(tray.isAnimating).toBe(true);
  });

  it('does not pick the tray through the hive above it', () => {
    const { tray, trayGroup, fire } = createHarness(true);

    fire('pointerdown', pointer({}));
    fire('pointerup', pointer({}));
    advanceAnimationTime(durationSeconds());

    expect(trayGroup.position.z).toBeCloseTo(0, 9);
    expect(tray.isAnimating).toBe(false);
  });

  it('does not pick the tray through a rack object in front of it (R11)', () => {
    const occluder = new Group();
    const blocker = new Mesh(new BoxGeometry(2, 2, 0.2), new MeshBasicMaterial());
    blocker.position.set(0, 0, 1);
    occluder.add(blocker);
    occluder.updateWorldMatrix(true, true);

    const { tray, trayGroup, fire } = createHarness(false, () => true, occluder);

    fire('pointerdown', pointer({}));
    fire('pointerup', pointer({}));
    advanceAnimationTime(durationSeconds());

    expect(trayGroup.position.z).toBeCloseTo(0, 9);
    expect(tray.isAnimating).toBe(false);
  });
});
