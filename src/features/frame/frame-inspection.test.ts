import { beforeEach, describe, expect, it } from 'vitest';
import { BoxGeometry, Group, Mesh, MeshBasicMaterial, PerspectiveCamera, Vector3 } from 'three';
import type { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { advanceAnimationTime, resetAnimationTime } from '../../../tests/support/gsap-clock';
import { dimensions, frameBottomInBox, millimetresToMetres } from '../../domain/dimensions';
import { BROOD_FRAME_NAME_PREFIX, BROOD_FRAME_NODES } from '../../domain/model-contract';
import type { Overlay } from '../ui/overlay';
import type { LoadedHive } from '../hive/hive';
import { createFrameInspection, type FrameInspection } from './frame-inspection';

interface Harness {
  inspection: FrameInspection;
  root: Group;
  frame: Group;
  camera: PerspectiveCamera;
  controls: OrbitControls;
  overlay: {
    readonly label: string | null;
    readonly actions: readonly string[];
    press(text: string): void;
  };
  readonly renderRequests: number;
  fire(type: 'pointerdown' | 'pointermove' | 'pointerup', event: PointerEvent): void;
  wheel(deltaY: number): void;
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

function wheelEvent(deltaY: number): WheelEvent {
  return { deltaY, preventDefault: () => {} } as WheelEvent;
}

function createHarness(canLift = true): Harness {
  const root = new Group();
  root.name = 'Hive';

  const slotY = millimetresToMetres(frameBottomInBox(dimensions.broodBox, dimensions.frameRest));

  const frame = new Group();
  frame.name = `${BROOD_FRAME_NAME_PREFIX}4`;
  frame.userData.frameNumber = 4;
  frame.position.set(0, slotY, 0);

  const topBar = new Mesh(new BoxGeometry(0.05, 0.05, 0.4), new MeshBasicMaterial());
  topBar.name = BROOD_FRAME_NODES.topBar;
  topBar.position.set(0, 0.14, 0);
  frame.add(topBar);
  root.add(frame);

  const camera = new PerspectiveCamera(45, 800 / 600, 0.01, 100);
  camera.position.set(0, slotY + 0.14, 2);
  camera.lookAt(0, slotY + 0.14, 0);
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
    target: new Vector3(0, slotY + 0.14, 0),
    update: () => true,
  } as unknown as OrbitControls;

  let actions = new Map<string, () => void>();
  let label: string | null = null;
  const overlay: Overlay = {
    setStatus: () => {},
    showFrameControls(text, nextActions): void {
      label = text;
      actions = new Map(nextActions.map((action) => [action.text, action.onAction]));
    },
    hideFrameControls(): void {
      label = null;
      actions = new Map();
    },
  };

  const listeners = new Map<string, (event: Event) => void>();
  const domElement = {
    getBoundingClientRect: () => ({ left: 0, top: 0, width: 800, height: 600 }),
    addEventListener: (type: string, listener: (event: Event) => void) =>
      listeners.set(type, listener),
    removeEventListener: (type: string) => listeners.delete(type),
  } as unknown as HTMLElement;

  let renderRequests = 0;
  const inspection = createFrameInspection({
    hive,
    camera,
    controls,
    domElement,
    overlay,
    canLift: () => canLift,
    requestRender: () => {
      renderRequests += 1;
    },
  });

  return {
    inspection,
    root,
    frame,
    camera,
    controls,
    overlay: {
      get label(): string | null {
        return label;
      },
      get actions(): readonly string[] {
        return [...actions.keys()];
      },
      press(text: string): void {
        actions.get(text)?.();
      },
    },
    get renderRequests(): number {
      return renderRequests;
    },
    fire(type, event): void {
      listeners.get(type)?.(event);
    },
    wheel(deltaY): void {
      listeners.get('wheel')?.(wheelEvent(deltaY));
    },
  };
}

function liftFrame(harness: Harness): void {
  harness.fire('pointerdown', pointer({}));
  harness.fire('pointerup', pointer({}));
}

function rotationAxis(value: { x: number; y: number; z: number }): Vector3 {
  return new Vector3(value.x, value.y, value.z).normalize();
}

const LIFT_SECONDS = 0.8;
const UPRIGHT_SECONDS = 0.3;
const RETURN_SECONDS = 0.7;
const TURN_SECONDS = 0.6;

beforeEach(resetAnimationTime);

describe('lifting a brood frame', () => {
  it('lifts a frame by tapping its top bar, shows its label and the buttons', () => {
    const harness = createHarness();

    liftFrame(harness);
    expect(harness.inspection.isAnimating).toBe(true);
    expect(harness.inspection.isHeld).toBe(true);

    advanceAnimationTime(LIFT_SECONDS);
    expect(harness.inspection.isAnimating).toBe(false);
    expect(harness.overlay.label).toBe('Nido — telaino 4 di 10');
    expect(harness.overlay.actions).toEqual(['Gira', 'Rimetti il telaino']);
    expect(harness.frame.parent?.name).toBe('HeldBroodFrame');
    expect(harness.frame.getObjectByName('Comb')).toBeDefined();
  });

  it('raises the frame clear of the rim by half its diagonal (R8)', () => {
    const harness = createHarness();
    liftFrame(harness);
    advanceAnimationTime(LIFT_SECONDS);

    const pivot = harness.frame.parent;
    if (!pivot) {
      throw new Error('The frame is not held.');
    }
    const halfDiagonal =
      Math.hypot(dimensions.broodBox.frameHeight, dimensions.broodBox.topBarLength) / 2;
    const rim = millimetresToMetres(dimensions.broodBox.wallHeight);

    expect(pivot.position.y - millimetresToMetres(halfDiagonal)).toBeGreaterThanOrEqual(rim);
  });

  it('does not lift a frame until the box is open', () => {
    const harness = createHarness(false);

    liftFrame(harness);
    advanceAnimationTime(LIFT_SECONDS);

    expect(harness.inspection.isHeld).toBe(false);
    expect(harness.inspection.isAnimating).toBe(false);
  });

  it('tips the held frame around the camera right vector on a vertical drag (R9.a)', () => {
    const harness = createHarness();
    liftFrame(harness);
    advanceAnimationTime(LIFT_SECONDS);

    const pivot = harness.frame.parent;
    if (!pivot) {
      throw new Error('The frame is not held.');
    }
    const before = pivot.quaternion.clone();

    harness.fire('pointerdown', pointer({ clientX: 400, clientY: 300 }));
    harness.fire('pointermove', pointer({ clientX: 400, clientY: 360 }));
    harness.fire('pointerup', pointer({ clientX: 400, clientY: 360 }));

    expect(pivot.quaternion.equals(before)).toBe(false);
    // The close-up camera looks along -X, so its right vector is -Z: a vertical
    // drag must rotate about Z, not about the old bogus X (view) axis.
    const axis = rotationAxis(pivot.quaternion);
    expect(Math.abs(axis.z)).toBeGreaterThan(Math.abs(axis.x));
  });

  it('yaws the held frame around the world up axis on a horizontal drag', () => {
    const harness = createHarness();
    liftFrame(harness);
    advanceAnimationTime(LIFT_SECONDS);

    const pivot = harness.frame.parent;
    if (!pivot) {
      throw new Error('The frame is not held.');
    }

    harness.fire('pointerdown', pointer({ clientX: 400, clientY: 300 }));
    harness.fire('pointermove', pointer({ clientX: 460, clientY: 300 }));
    harness.fire('pointerup', pointer({ clientX: 460, clientY: 300 }));

    const axis = rotationAxis(pivot.quaternion);
    expect(Math.abs(axis.y)).toBeGreaterThan(Math.abs(axis.x));
  });

  it('turns the frame upright before it descends past the rim (R12.a)', () => {
    const harness = createHarness();
    const rim = millimetresToMetres(dimensions.broodBox.wallHeight);
    const halfDiagonal = millimetresToMetres(
      Math.hypot(dimensions.broodBox.frameHeight, dimensions.broodBox.topBarLength) / 2,
    );

    liftFrame(harness);
    advanceAnimationTime(LIFT_SECONDS);

    const pivot = harness.frame.parent;
    if (!pivot) {
      throw new Error('The frame is not held.');
    }
    const heldCentre = pivot.position.y;

    // Turn it well away from upright before putting it back.
    harness.fire('pointerdown', pointer({ clientX: 400, clientY: 300 }));
    harness.fire('pointermove', pointer({ clientX: 500, clientY: 420 }));
    harness.fire('pointerup', pointer({ clientX: 500, clientY: 420 }));

    harness.overlay.press('Rimetti il telaino');
    // The upright turn happens first, with the frame still at the held height.
    advanceAnimationTime(UPRIGHT_SECONDS);

    expect(pivot.quaternion.x).toBeCloseTo(0, 6);
    expect(pivot.quaternion.y).toBeCloseTo(0, 6);
    expect(pivot.quaternion.z).toBeCloseTo(0, 6);
    expect(pivot.position.y).toBeCloseTo(heldCentre, 6);
    expect(pivot.position.y - halfDiagonal).toBeGreaterThanOrEqual(rim);

    // Halfway through the descent it is still upright and has cleared the rim.
    advanceAnimationTime(RETURN_SECONDS / 2);
    expect(pivot.quaternion.x).toBeCloseTo(0, 6);
    expect(pivot.quaternion.y).toBeCloseTo(0, 6);
    expect(pivot.quaternion.z).toBeCloseTo(0, 6);
    expect(pivot.position.y).toBeLessThan(heldCentre);

    advanceAnimationTime(RETURN_SECONDS);
    expect(harness.inspection.isHeld).toBe(false);
  });

  it('puts the frame back in its own slot, upright, and restores the camera (R12.a)', () => {
    const harness = createHarness();
    const slot = harness.frame.position.clone();
    const cameraStart = harness.camera.position.clone();
    const targetStart = harness.controls.target.clone();

    liftFrame(harness);
    advanceAnimationTime(LIFT_SECONDS);
    expect(harness.frame.parent?.name).toBe('HeldBroodFrame');

    // Turn it away from upright before putting it back.
    harness.fire('pointerdown', pointer({ clientX: 400, clientY: 300 }));
    harness.fire('pointermove', pointer({ clientX: 470, clientY: 360 }));
    harness.fire('pointerup', pointer({ clientX: 470, clientY: 360 }));

    harness.overlay.press('Rimetti il telaino');
    advanceAnimationTime(UPRIGHT_SECONDS + RETURN_SECONDS);

    expect(harness.inspection.isHeld).toBe(false);
    expect(harness.inspection.isAnimating).toBe(false);
    expect(harness.frame.parent).toBe(harness.root);
    expect(harness.frame.position.x).toBeCloseTo(slot.x, 9);
    expect(harness.frame.position.y).toBeCloseTo(slot.y, 9);
    expect(harness.frame.position.z).toBeCloseTo(slot.z, 9);
    expect(harness.frame.quaternion.x).toBeCloseTo(0, 9);
    expect(harness.frame.quaternion.y).toBeCloseTo(0, 9);
    expect(harness.frame.quaternion.z).toBeCloseTo(0, 9);
    expect(harness.frame.getObjectByName('Comb')).toBeUndefined();
    expect(harness.overlay.label).toBeNull();
    expect(harness.camera.position.distanceTo(cameraStart)).toBeLessThan(1e-9);
    expect(harness.controls.target.distanceTo(targetStart)).toBeLessThan(1e-9);
  });
});

describe('working on a held frame', () => {
  function heldPivot(harness: Harness): Group {
    const pivot = harness.frame.parent;
    if (!pivot) {
      throw new Error('The frame is not held.');
    }
    return pivot as Group;
  }

  it('turns the frame over about the vertical axis, keeping the comb vertical (R9.b)', () => {
    const harness = createHarness();
    liftFrame(harness);
    advanceAnimationTime(LIFT_SECONDS);
    const pivot = heldPivot(harness);

    expect(harness.overlay.actions).toContain('Gira');
    harness.overlay.press('Gira');
    expect(harness.inspection.isAnimating).toBe(true);

    const step = TURN_SECONDS / 6;
    for (let index = 0; index < 6; index += 1) {
      advanceAnimationTime(step);
      // A yaw around the world up axis never tips the comb out of vertical.
      expect(pivot.quaternion.x).toBeCloseTo(0, 6);
      expect(pivot.quaternion.z).toBeCloseTo(0, 6);
    }

    // Half a turn shows the other face.
    expect(Math.abs(pivot.quaternion.y)).toBeCloseTo(1, 6);
    expect(pivot.quaternion.w).toBeCloseTo(0, 6);
    expect(harness.inspection.isAnimating).toBe(false);
  });

  it('flips back on a second press and ignores presses while turning (R9.b)', () => {
    const harness = createHarness();
    liftFrame(harness);
    advanceAnimationTime(LIFT_SECONDS);
    const pivot = heldPivot(harness);

    harness.overlay.press('Gira');
    advanceAnimationTime(TURN_SECONDS / 2);
    // Pressing again mid-turn is ignored: it must not stack a second turn.
    harness.overlay.press('Gira');
    advanceAnimationTime(TURN_SECONDS / 2);
    expect(Math.abs(pivot.quaternion.y)).toBeCloseTo(1, 6);

    harness.overlay.press('Gira');
    advanceAnimationTime(TURN_SECONDS);
    expect(pivot.quaternion.x).toBeCloseTo(0, 6);
    expect(pivot.quaternion.y).toBeCloseTo(0, 6);
    expect(pivot.quaternion.z).toBeCloseTo(0, 6);
    expect(Math.abs(pivot.quaternion.w)).toBeCloseTo(1, 6);
  });

  it('zooms the close-up camera with the wheel, within limits (R9.c)', () => {
    const harness = createHarness();
    liftFrame(harness);
    advanceAnimationTime(LIFT_SECONDS);

    const distance = (): number => harness.camera.position.distanceTo(harness.controls.target);
    const start = distance();
    const before = harness.renderRequests;

    harness.wheel(-200);
    expect(distance()).toBeLessThan(start);
    expect(harness.renderRequests).toBeGreaterThan(before);

    for (let index = 0; index < 60; index += 1) {
      harness.wheel(1000);
    }
    const farthest = distance();
    harness.wheel(1000);
    expect(distance()).toBeCloseTo(farthest, 9);

    for (let index = 0; index < 120; index += 1) {
      harness.wheel(-1000);
    }
    const nearest = distance();
    harness.wheel(-1000);
    expect(distance()).toBeCloseTo(nearest, 9);
    expect(nearest).toBeLessThan(farthest);
  });

  it('zooms the close-up camera with a two-finger pinch (R9.c)', () => {
    const harness = createHarness();
    liftFrame(harness);
    advanceAnimationTime(LIFT_SECONDS);

    const distance = (): number => harness.camera.position.distanceTo(harness.controls.target);
    const start = distance();

    harness.fire('pointerdown', pointer({ clientX: 400, clientY: 300 }));
    harness.fire(
      'pointerdown',
      pointer({ pointerId: 2, isPrimary: false, clientX: 500, clientY: 300 }),
    );
    // Fingers moving apart zoom in.
    harness.fire(
      'pointermove',
      pointer({ pointerId: 2, isPrimary: false, clientX: 600, clientY: 300 }),
    );
    expect(distance()).toBeLessThan(start);

    harness.fire(
      'pointerup',
      pointer({ pointerId: 2, isPrimary: false, clientX: 600, clientY: 300 }),
    );
    harness.fire('pointerup', pointer({ clientX: 400, clientY: 300 }));
  });

  it('does not zoom when no frame is held', () => {
    const harness = createHarness();
    const start = harness.camera.position.clone();

    harness.wheel(-200);

    expect(harness.camera.position.distanceTo(start)).toBeLessThan(1e-9);
  });
});
