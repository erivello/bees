import { beforeEach, describe, expect, it } from 'vitest';
import { BoxGeometry, Group, Mesh, MeshBasicMaterial, PerspectiveCamera } from 'three';
import { advanceAnimationTime, resetAnimationTime } from '../../../tests/support/gsap-clock';
import type { FrameKind } from '../../domain/comb';
import { dimensions, millimetresToMetres } from '../../domain/dimensions';
import { hiveLayout } from '../../domain/hive';
import {
  removableComponentCentre,
  restingPositions,
  type RemovableComponent,
} from '../../domain/hive-opening';
import { createHiveInspection, type HiveInspection } from './inspection';
import type { LoadedHive } from './hive';

type PointerListener = (event: PointerEvent) => void;

interface Harness {
  inspection: HiveInspection;
  roof: Group;
  queenExcluder: Group;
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

interface HarnessOptions {
  canInteract?: () => boolean;
  withSuperFrame?: boolean;
  occluder?: Group;
  framesOut?: () => ReadonlySet<FrameKind>;
  onReturnBlocked?: (component: RemovableComponent) => void;
}

function createHarness(options: HarnessOptions = {}): Harness {
  const {
    canInteract = () => true,
    withSuperFrame = false,
    occluder,
    framesOut,
    onReturnBlocked,
  } = options;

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

  if (withSuperFrame) {
    const frame = new Group();
    frame.userData.frameNumber = 5;
    frame.userData.frameKind = 'super';
    const topBar = new Mesh(new BoxGeometry(0.4, 0.2, 0.2), new MeshBasicMaterial());
    topBar.position.set(0, 1, 1);
    frame.add(topBar);
    superComponent.add(frame);
  }

  const root = new Group();
  root.add(roof, innerCover, superComponent, queenExcluder);

  const installed = hiveLayout();
  const hive: LoadedHive = {
    root,
    removable: { roof, innerCover, super: superComponent, queenExcluder },
    installed: {
      roof: installed.roof,
      innerCover: installed.innerCover,
      super: installed.superBox,
      queenExcluder: installed.queenExcluder,
    },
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

  const inspection = createHiveInspection(hive, camera, domElement, {
    canInteract,
    pickRoots: occluder ? [root, occluder] : [root],
    framesOut,
    onReturnBlocked,
  });

  return {
    inspection,
    roof,
    queenExcluder,
    fire(type, event): void {
      listeners.get(type)?.(event);
    },
  };
}

beforeEach(resetAnimationTime);

describe('hive inspection input', () => {
  it('has no depth-of-field focus while the hive is closed', () => {
    const { inspection } = createHarness();
    expect(inspection.focusPoint).toBeNull();
  });

  it('focuses the depth of field on the lifted component centre (SPEC §12.1)', () => {
    const { inspection, roof, fire } = createHarness();
    const layout = hiveLayout();
    const resting = restingPositions();

    fire('pointerdown', pointer({}));
    fire('pointerup', pointer({}));
    advanceAnimationTime(1);

    const focus = inspection.focusPoint;
    expect(focus).not.toBeNull();
    expect(focus?.x).toBeCloseTo(resting.roof.x, 6);
    expect(focus?.z).toBeCloseTo(resting.roof.z, 6);
    // Above the ground, not at the removable group's origin under the hive.
    expect(focus?.y).toBeGreaterThan(0);
    expect(focus?.y).not.toBeCloseTo(roof.position.y, 3);
    expect(focus?.y).toBeCloseTo(removableComponentCentre('roof', layout.roof, roof.position).y, 6);
  });

  it('ignores taps while interaction is disabled', () => {
    let allowed = false;
    const { inspection, fire } = createHarness({ canInteract: () => allowed });

    fire('pointerdown', pointer({}));
    fire('pointerup', pointer({}));
    expect(inspection.isAnimating).toBe(false);

    allowed = true;
    fire('pointerdown', pointer({}));
    fire('pointerup', pointer({}));
    expect(inspection.isAnimating).toBe(true);
  });

  it('moves the roof after a primary left tap', () => {
    const { inspection, roof, fire } = createHarness();

    fire('pointerdown', pointer({}));
    fire('pointerup', pointer({}));
    advanceAnimationTime(1);

    expect(roof.position.x).toBeLessThan(0);
    expect(inspection.isAnimating).toBe(false);
  });

  it('does not open the hive through a rack object in front of it (R11)', () => {
    const occluder = new Group();
    const blocker = new Mesh(new BoxGeometry(2, 2, 0.2), new MeshBasicMaterial());
    blocker.position.set(0, 1, 1);
    occluder.add(blocker);
    occluder.updateWorldMatrix(true, true);

    const { inspection, roof, fire } = createHarness({ occluder });

    fire('pointerdown', pointer({}));
    fire('pointerup', pointer({}));
    advanceAnimationTime(1);

    expect(roof.position.x).toBeCloseTo(0, 9);
    expect(inspection.isAnimating).toBe(false);
  });

  it('lifts a high component clear of its installed height', () => {
    const { inspection, roof, fire } = createHarness();
    const liftHeight = millimetresToMetres(dimensions.inspection.liftHeight);
    const startY = roof.position.y;

    fire('pointerdown', pointer({}));
    fire('pointerup', pointer({}));
    expect(inspection.isAnimating).toBe(true);

    let peak = startY;
    for (let step = 0; step < 12; step += 1) {
      advanceAnimationTime(0.05);
      peak = Math.max(peak, roof.position.y);
    }
    advanceAnimationTime(0.1);
    expect(inspection.isAnimating).toBe(false);
    expect(roof.position.x).toBeLessThan(0);
    expect(peak - startY).toBeGreaterThan(liftHeight / 3);
    expect(peak - roof.position.y).toBeGreaterThan(liftHeight / 3);
  });

  it('ignores a tap while a component is moving', () => {
    const { inspection, roof, fire } = createHarness();

    fire('pointerdown', pointer({}));
    fire('pointerup', pointer({}));
    advanceAnimationTime(0.1);
    expect(inspection.isAnimating).toBe(true);

    fire('pointerdown', pointer({}));
    fire('pointerup', pointer({}));
    expect(inspection.isAnimating).toBe(true);

    advanceAnimationTime(1);

    expect(inspection.isAnimating).toBe(false);
    expect(roof.position.x).toBeLessThan(0);
    expect(roof.position.y).toBeLessThan(0);
  });

  it('stops a running motion when disposed', () => {
    const { inspection, roof, fire } = createHarness();

    fire('pointerdown', pointer({}));
    fire('pointerup', pointer({}));
    advanceAnimationTime(0.1);
    const height = roof.position.y;

    inspection.dispose();
    advanceAnimationTime(1);

    expect(roof.position.y).toBeCloseTo(height, 9);
    expect(inspection.isAnimating).toBe(false);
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

  it('leaves a tap on a frame to the frame inspection instead of taking its box off (R8)', () => {
    const { inspection, roof, fire } = createHarness({ withSuperFrame: true });

    fire('pointerdown', pointer({}));
    fire('pointerup', pointer({}));
    advanceAnimationTime(1);

    // The super frame sits inside the removable super: tapping it must not rip
    // the whole super off the hive.
    expect(roof.position.x).toBeCloseTo(0, 9);
    expect(inspection.isAnimating).toBe(false);
  });
});

describe('frame reachability (R8)', () => {
  it('is false while the hive is closed', () => {
    const { inspection } = createHarness();
    expect(inspection.canExtractFrames('super')).toBe(false);
    expect(inspection.canExtractFrames('brood')).toBe(false);
  });

  it('reaches the super frames once the inner cover is off with the super still on the hive', () => {
    const { inspection } = createHarness();

    // Roof then inner cover: the super comes off after the inner cover, so at
    // this point it is still in place.
    expect(inspection.removeNext()).toBe(true);
    advanceAnimationTime(1);
    expect(inspection.canExtractFrames('super')).toBe(false);

    expect(inspection.removeNext()).toBe(true);
    advanceAnimationTime(1);
    expect(inspection.canExtractFrames('super')).toBe(true);

    // Taking the super off puts it on the ground: its frames stay with it.
    expect(inspection.removeNext()).toBe(true);
    advanceAnimationTime(1);
    expect(inspection.canExtractFrames('super')).toBe(false);
  });

  it('reaches the brood frames only with everything above them off', () => {
    const { inspection } = createHarness();

    for (let step = 0; step < 3; step += 1) {
      expect(inspection.removeNext()).toBe(true);
      advanceAnimationTime(1);
    }
    expect(inspection.canExtractFrames('brood')).toBe(false);

    expect(inspection.removeNext()).toBe(true);
    advanceAnimationTime(1);
    expect(inspection.canExtractFrames('brood')).toBe(true);
  });
});

describe('closing a box while its frames are out (R13)', () => {
  it('keeps the queen excluder off while a brood frame is out (R13.a)', () => {
    let framesOut = new Set<FrameKind>(['brood']);
    const blocked: RemovableComponent[] = [];
    const { inspection, queenExcluder } = createHarness({
      framesOut: () => framesOut,
      onReturnBlocked: (component) => blocked.push(component),
    });

    for (let step = 0; step < 4; step += 1) {
      expect(inspection.removeNext()).toBe(true);
      advanceAnimationTime(1);
    }
    const restingX = queenExcluder.position.x;

    expect(inspection.returnNext()).toBe(false);
    advanceAnimationTime(1);
    expect(inspection.isAnimating).toBe(false);
    expect(queenExcluder.position.x).toBeCloseTo(restingX, 9);
    expect(blocked).toEqual(['queenExcluder']);

    // With the frames back, the same attempt goes through as today (R13.b).
    framesOut = new Set();
    expect(inspection.returnNext()).toBe(true);
    advanceAnimationTime(1);
    expect(inspection.isAnimating).toBe(false);
  });

  it('keeps the inner cover off while a super frame is out (R13.a)', () => {
    let framesOut = new Set<FrameKind>(['super']);
    const blocked: RemovableComponent[] = [];
    const { inspection } = createHarness({
      framesOut: () => framesOut,
      onReturnBlocked: (component) => blocked.push(component),
    });

    // Roof and inner cover off, with the super still on the hive for its frames.
    for (let step = 0; step < 2; step += 1) {
      expect(inspection.removeNext()).toBe(true);
      advanceAnimationTime(1);
    }

    expect(inspection.returnNext()).toBe(false);
    advanceAnimationTime(1);
    expect(inspection.isAnimating).toBe(false);
    expect(blocked).toEqual(['innerCover']);

    framesOut = new Set();
    expect(inspection.returnNext()).toBe(true);
    advanceAnimationTime(1);
    expect(inspection.isAnimating).toBe(false);
  });

  it('lets a component without frames of its own back in the same state', () => {
    const { inspection } = createHarness({
      framesOut: () => new Set<FrameKind>(['brood']),
      onReturnBlocked: () => {
        throw new Error('The roof is not blocked by frames.');
      },
    });

    expect(inspection.removeNext()).toBe(true);
    advanceAnimationTime(1);

    expect(inspection.returnNext()).toBe(true);
    advanceAnimationTime(1);
    expect(inspection.isAnimating).toBe(false);
  });

  it('lets the super back empty while its own frames are still on the rack', () => {
    const { inspection } = createHarness({
      framesOut: () => new Set<FrameKind>(['super']),
      onReturnBlocked: () => {
        throw new Error('The super is not blocked by its own frames.');
      },
    });

    // Roof, inner cover and super off, with the queen excluder still in place.
    for (let step = 0; step < 3; step += 1) {
      expect(inspection.removeNext()).toBe(true);
      advanceAnimationTime(1);
    }

    // It goes back empty, then takes its frames from the rack, then the inner
    // cover; blocking it on its own frames would deadlock it on the ground.
    expect(inspection.returnNext()).toBe(true);
    advanceAnimationTime(1);
    expect(inspection.isAnimating).toBe(false);
  });

  it('closes the whole hive once the frames are back (end to end)', () => {
    let framesOut = new Set<FrameKind>(['brood']);
    const { inspection } = createHarness({
      framesOut: () => framesOut,
      onReturnBlocked: () => {},
    });

    for (let step = 0; step < 4; step += 1) {
      expect(inspection.removeNext()).toBe(true);
      advanceAnimationTime(1);
    }

    // Blocked on the queen excluder while brood frames are out.
    expect(inspection.returnNext()).toBe(false);
    advanceAnimationTime(1);

    framesOut = new Set();
    for (let step = 0; step < 4; step += 1) {
      expect(inspection.returnNext()).toBe(true);
      advanceAnimationTime(1);
      expect(inspection.isAnimating).toBe(false);
    }
    // Nothing is left off the hive.
    expect(inspection.returnNext()).toBe(false);
  });
});
