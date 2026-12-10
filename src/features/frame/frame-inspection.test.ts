import { beforeEach, describe, expect, it } from 'vitest';
import { BoxGeometry, Group, Mesh, MeshBasicMaterial, PerspectiveCamera, Vector3 } from 'three';
import type { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { advanceAnimationTime, resetAnimationTime } from '../../../tests/support/gsap-clock';
import { BROOD_FRAME_NODES } from '../../domain/model-contract';
import type { Overlay } from '../ui/overlay';
import type { LoadedHive } from '../hive/hive';
import { createFrameInspection, type FrameInspection } from './frame-inspection';

type Listener = (event: PointerEvent) => void;

interface Harness {
  inspection: FrameInspection;
  root: Group;
  frame: Group;
  overlay: { shown: string | null; trigger(): void };
  fire(type: 'pointerdown' | 'pointermove' | 'pointerup', event: PointerEvent): void;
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

function createHarness(canLift = true): Harness {
  const root = new Group();
  root.name = 'Hive';

  const frame = new Group();
  frame.name = 'BroodFrame_4';
  frame.userData.frameNumber = 4;

  const topBar = new Mesh(new BoxGeometry(0.05, 0.05, 0.4), new MeshBasicMaterial());
  topBar.name = BROOD_FRAME_NODES.topBar;
  topBar.position.set(0, 0.14, 0);
  frame.add(topBar);
  root.add(frame);

  const camera = new PerspectiveCamera(45, 800 / 600, 0.01, 100);
  camera.position.set(0, 0.14, 2);
  camera.lookAt(0, 0.14, 0);
  camera.updateMatrixWorld(true);
  root.updateWorldMatrix(true, true);

  const hijack = new Group();
  hijack.name = 'NotAFrame';
  hijack.add(new Mesh(new BoxGeometry(0.2, 0.2, 0.2), new MeshBasicMaterial()));
  hijack.position.set(10, 0, 0);
  root.add(hijack);

  const hive = {
    root,
    removable: {
      roof: new Group(),
      innerCover: new Group(),
      super: new Group(),
      queenExcluder: new Group(),
    },
    installed: {
      roof: { x: 0, y: 0, z: 0 },
      innerCover: { x: 0, y: 0, z: 0 },
      super: { x: 0, y: 0, z: 0 },
      queenExcluder: { x: 0, y: 0, z: 0 },
    },
  } as unknown as LoadedHive;

  const controls = {
    enabled: true,
    target: new Vector3(0, 0.14, 0),
    update: () => true,
  } as unknown as OrbitControls;

  let action: (() => void) | null = null;
  const overlayState = { shown: null as string | null };
  const overlay: Overlay = {
    setStatus: () => {},
    showAction(text, onAction): void {
      overlayState.shown = text;
      action = onAction;
    },
    hideAction(): void {
      overlayState.shown = null;
      action = null;
    },
  };

  const listeners = new Map<string, Listener>();
  const domElement = {
    getBoundingClientRect: () => ({ left: 0, top: 0, width: 800, height: 600 }),
    addEventListener: (type: string, listener: Listener) => listeners.set(type, listener),
    removeEventListener: (type: string) => listeners.delete(type),
  } as unknown as HTMLElement;

  const inspection = createFrameInspection({
    hive,
    camera,
    controls,
    domElement,
    overlay,
    canLift: () => canLift,
    requestRender: () => {},
  });

  return {
    inspection,
    root,
    frame,
    overlay: {
      get shown(): string | null {
        return overlayState.shown;
      },
      trigger(): void {
        action?.();
      },
    },
    fire(type, event): void {
      listeners.get(type)?.(event);
    },
  };
}

function liftFrame(harness: Harness): void {
  harness.fire('pointerdown', pointer({}));
  harness.fire('pointerup', pointer({}));
}

const LIFT_SECONDS = 0.8;

beforeEach(resetAnimationTime);

describe('lifting a brood frame', () => {
  it('lifts a frame by tapping its top bar and shows the put-back button', () => {
    const harness = createHarness();

    liftFrame(harness);
    expect(harness.inspection.isAnimating).toBe(true);
    expect(harness.inspection.isHeld).toBe(true);

    advanceAnimationTime(LIFT_SECONDS);
    expect(harness.inspection.isAnimating).toBe(false);
    expect(harness.overlay.shown).toBe('Rimetti il telaino');
    expect(harness.frame.parent?.name).toBe('HeldBroodFrame');
    expect(harness.frame.getObjectByName('Comb')).toBeDefined();
  });

  it('does not lift a frame until the box is open', () => {
    const harness = createHarness(false);

    liftFrame(harness);
    advanceAnimationTime(LIFT_SECONDS);

    expect(harness.inspection.isHeld).toBe(false);
    expect(harness.inspection.isAnimating).toBe(false);
  });

  it('rotates the held frame while dragging', () => {
    const harness = createHarness();
    liftFrame(harness);
    advanceAnimationTime(LIFT_SECONDS);

    const pivot = harness.frame.parent;
    if (!pivot) {
      throw new Error('The frame is not held.');
    }
    const before = pivot.quaternion.clone();

    harness.fire('pointerdown', pointer({ clientX: 400, clientY: 300 }));
    harness.fire('pointermove', pointer({ clientX: 480, clientY: 360 }));
    harness.fire('pointerup', pointer({ clientX: 480, clientY: 360 }));

    expect(pivot.quaternion.equals(before)).toBe(false);
  });

  it('puts the frame back in its own slot and returns to the hive view', () => {
    const harness = createHarness();
    const slot = harness.frame.position.clone();

    liftFrame(harness);
    advanceAnimationTime(LIFT_SECONDS);
    expect(harness.frame.parent?.name).toBe('HeldBroodFrame');

    harness.overlay.trigger();
    advanceAnimationTime(LIFT_SECONDS);

    expect(harness.inspection.isHeld).toBe(false);
    expect(harness.inspection.isAnimating).toBe(false);
    expect(harness.frame.parent).toBe(harness.root);
    expect(harness.frame.position.x).toBeCloseTo(slot.x, 9);
    expect(harness.frame.position.y).toBeCloseTo(slot.y, 9);
    expect(harness.frame.position.z).toBeCloseTo(slot.z, 9);
    expect(harness.frame.getObjectByName('Comb')).toBeUndefined();
    expect(harness.overlay.shown).toBeNull();
  });
});
