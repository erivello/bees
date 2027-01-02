import { beforeEach, describe, expect, it } from 'vitest';
import {
  BoxGeometry,
  Group,
  Mesh,
  MeshBasicMaterial,
  PerspectiveCamera,
  Vector3,
  type Object3D,
} from 'three';
import type { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { advanceAnimationFrames, resetAnimationTime } from '../../../tests/support/gsap-clock';
import type { FrameKind } from '../../domain/comb';
import { dimensions, millimetresToMetres } from '../../domain/dimensions';
import { focusTarget } from '../../domain/focus';
import { hiveLayout } from '../../domain/hive';
import type { RemovableComponent } from '../../domain/hive-opening';
import {
  BROOD_FRAME_NAME_PREFIX,
  BROOD_FRAME_NODES,
  SUPER_FRAME_NAME_PREFIX,
  SUPER_FRAME_NODES,
} from '../../domain/model-contract';
import type { BeeModels } from '../bees/bees';
import { createFrameInspection, type FrameInspection } from '../frame/frame-inspection';
import type { Overlay } from '../ui/overlay';
import type { LoadedHive } from './hive';
import { createHiveInspection, type HiveInspection } from './inspection';

const LIFT_SECONDS = 0.8;
const UPRIGHT_SECONDS = 0.3;
const RETURN_SECONDS = 0.7;
const HANG_SECONDS = UPRIGHT_SECONDS + RETURN_SECONDS;
const MOVE_SECONDS = 1;
let activeFrameInspection: FrameInspection | null = null;

function advanceAnimationTime(seconds: number): void {
  advanceAnimationFrames(
    seconds,
    () => activeFrameInspection?.updateView(),
    () => activeFrameInspection?.isPreparing ?? false,
  );
}

type PointerListener = (event: PointerEvent) => void;

interface Harness {
  hiveInspection: HiveInspection;
  frameInspection: FrameInspection;
  root: Group;
  rack: Group;
  broodFrame: Group;
  superFrame: Group;
  superGroup: Group;
  innerCover: Group;
  innerCoverMesh: Mesh;
  overlay: {
    readonly actions: readonly string[];
    press(text: string): void;
  };
  readonly blocked: readonly RemovableComponent[];
  readonly renderRequests: number;
  aimAt(object: Object3D): void;
  fireHive(type: 'pointerdown' | 'pointerup', event: PointerEvent): void;
  fireFrame(type: 'pointerdown' | 'pointerup', event: PointerEvent): void;
}

function pointer(overrides: Partial<PointerEvent> = {}): PointerEvent {
  return {
    isPrimary: true,
    button: 0,
    pointerId: 1,
    clientX: 400,
    clientY: 300,
    ...overrides,
  } as PointerEvent;
}

function fakeDomElement(listeners: Map<string, PointerListener>): HTMLElement {
  return {
    getBoundingClientRect: () => ({ left: 0, top: 0, width: 800, height: 600 }),
    addEventListener: (type: string, listener: PointerListener) => listeners.set(type, listener),
    removeEventListener: (type: string) => listeners.delete(type),
  } as unknown as HTMLElement;
}

/**
 * Builds both inspections wired as the app does: the frame inspection reports
 * which boxes have frames out to the hive inspection, and the hive's box state
 * gates extraction and put-back.
 */
function createHarness(): Harness {
  const layout = hiveLayout();

  const makeFrame = (
    kind: FrameKind,
    number: number,
    position: { x: number; y: number; z: number },
  ) => {
    const frame = new Group();
    frame.name = `${kind === 'super' ? SUPER_FRAME_NAME_PREFIX : BROOD_FRAME_NAME_PREFIX}${number}`;
    frame.userData.frameNumber = number;
    frame.userData.frameKind = kind;
    frame.position.set(position.x, position.y, position.z);

    const topBar = new Mesh(new BoxGeometry(0.05, 0.05, 0.4), new MeshBasicMaterial());
    topBar.name = kind === 'super' ? SUPER_FRAME_NODES.topBar : BROOD_FRAME_NODES.topBar;
    topBar.position.set(0, 0.14, 0);
    frame.add(topBar);
    return frame;
  };

  const broodSlot = layout.frames[3] ?? { x: 0, y: 0, z: 0 };
  const broodFrame = makeFrame('brood', 4, broodSlot);
  const superSlot = layout.superFrames[4] ?? { x: 0, y: 0, z: 0 };
  const superFrame = makeFrame('super', 5, superSlot);

  const roof = new Group();
  roof.userData.component = 'roof';
  const innerCover = new Group();
  innerCover.userData.component = 'innerCover';
  const innerCoverMesh = new Mesh(new BoxGeometry(0.4, 0.1, 0.5), new MeshBasicMaterial());
  innerCoverMesh.position.set(layout.innerCover.x, layout.innerCover.y, layout.innerCover.z);
  innerCover.add(innerCoverMesh);
  const superGroup = new Group();
  superGroup.userData.component = 'super';
  const queenExcluder = new Group();
  queenExcluder.userData.component = 'queenExcluder';

  const root = new Group();
  root.name = 'Hive';
  root.add(roof, innerCover, superGroup, queenExcluder, broodFrame);
  superGroup.add(superFrame);

  const hive: LoadedHive = {
    root,
    removable: { roof, innerCover, super: superGroup, queenExcluder },
    installed: {
      roof: layout.roof,
      innerCover: layout.innerCover,
      super: layout.superBox,
      queenExcluder: layout.queenExcluder,
    },
  };

  const rack = new Group();
  rack.name = 'FrameRackStand';
  rack.position.set(1.2, 0, 0);

  const camera = new PerspectiveCamera(45, 800 / 600, 0.01, 100);
  camera.updateMatrixWorld(true);
  root.updateWorldMatrix(true, true);

  const controls = {
    enabled: true,
    target: new Vector3(0, 0, 0),
    update: () => true,
  } as unknown as OrbitControls;

  let actions = new Map<string, () => void>();
  const overlay: Overlay = {
    setStatus: () => {},
    showMessage: () => {},
    showFrameControls(_text, nextActions): void {
      actions = new Map(nextActions.map((action) => [action.text, action.onAction]));
    },
    hideFrameControls(): void {
      actions = new Map();
    },
    showCellCard: () => {},
    hideCellCard: () => {},
  };

  const frameListeners = new Map<string, PointerListener>();
  const hiveListeners = new Map<string, PointerListener>();

  let hiveInspection: HiveInspection | null = null;
  let renderRequests = 0;
  const beeModels: BeeModels = {
    advance: () => {},
    pause: () => {},
    seconds: 0,
    parts: {
      worker: [
        { geometry: new BoxGeometry(0.002, 0.003, 0.01), material: new MeshBasicMaterial() },
      ],
      drone: [
        { geometry: new BoxGeometry(0.003, 0.004, 0.014), material: new MeshBasicMaterial() },
      ],
      queen: [
        { geometry: new BoxGeometry(0.003, 0.004, 0.018), material: new MeshBasicMaterial() },
      ],
    },
  };
  const frameInspection = createFrameInspection({
    hive,
    rack,
    camera,
    controls,
    domElement: fakeDomElement(frameListeners),
    overlay,
    canLiftBrood: () =>
      (hiveInspection?.canExtractFrames('brood') ?? false) &&
      !(hiveInspection?.isAnimating ?? false),
    canLiftSuper: () =>
      (hiveInspection?.canExtractFrames('super') ?? false) &&
      !(hiveInspection?.isAnimating ?? false),
    canPutBack: (kind) => hiveInspection?.canExtractFrames(kind) ?? false,
    getQualityTier: () => 'high',
    beeModels,
    requestRender: () => {
      renderRequests += 1;
    },
  });
  activeFrameInspection = frameInspection;

  const blocked: RemovableComponent[] = [];
  hiveInspection = createHiveInspection(hive, camera, fakeDomElement(hiveListeners), {
    canInteract: () => !frameInspection.isHeld && !frameInspection.isAnimating,
    pickRoots: [root, rack],
    framesOut: () => frameInspection.framesOut,
    onReturnBlocked: (component) => blocked.push(component),
  });

  function aimAt(object: Object3D): void {
    root.updateWorldMatrix(true, true);
    rack.updateWorldMatrix(true, true);
    object.updateWorldMatrix(true, false);
    const world = object.getWorldPosition(new Vector3());
    camera.position.copy(world).add(new Vector3(0, 0.05, 1));
    camera.lookAt(world);
    camera.updateMatrixWorld(true);
  }

  return {
    hiveInspection,
    frameInspection,
    root,
    rack,
    broodFrame,
    superFrame,
    superGroup,
    innerCover,
    innerCoverMesh,
    overlay: {
      get actions(): readonly string[] {
        return [...actions.keys()];
      },
      press(text: string): void {
        actions.get(text)?.();
      },
    },
    get blocked(): readonly RemovableComponent[] {
      return blocked;
    },
    get renderRequests(): number {
      return renderRequests;
    },
    aimAt,
    fireHive(type, event): void {
      hiveListeners.get(type)?.(event);
    },
    fireFrame(type, event): void {
      frameListeners.get(type)?.(event);
    },
  };
}

function aimAtFrame(harness: Harness, frame: Group): void {
  const topBar = frame.getObjectByName(
    frame.userData.frameKind === 'super' ? SUPER_FRAME_NODES.topBar : BROOD_FRAME_NODES.topBar,
  );
  if (!topBar) {
    throw new Error('The frame has no top bar.');
  }
  harness.aimAt(topBar);
}

function tap(harness: Harness, frame: Group): void {
  aimAtFrame(harness, frame);
  harness.fireFrame('pointerdown', pointer());
  harness.fireFrame('pointerup', pointer());
}

/** The point the app's depth of field focuses on, resolved as `app.ts` does. */
function resolvedFocus(harness: Harness): Vector3 | null {
  const point = focusTarget(harness.frameInspection.focusPoint, harness.hiveInspection.focusPoint);
  return point?.clone() ?? null;
}

/** The frame centre in world space, where the depth of field should focus. */
function frameCentre(frame: Object3D): Vector3 {
  const halfFrame = millimetresToMetres(dimensions.superBox.frameHeight) / 2;
  const centre = frame.getWorldPosition(new Vector3());
  centre.y += halfFrame;
  return centre;
}

beforeEach(() => {
  resetAnimationTime();
  activeFrameInspection = null;
});

describe('closing the hive with real frames out (R13, end to end)', () => {
  it('extracts frames from both boxes, is blocked when closing, puts them back and closes', () => {
    const harness = createHarness();

    // Super frames are reachable with the inner cover off and the super on.
    expect(harness.hiveInspection.removeNext()).toBe(true);
    advanceAnimationTime(MOVE_SECONDS);
    expect(harness.hiveInspection.removeNext()).toBe(true);
    advanceAnimationTime(MOVE_SECONDS);

    tap(harness, harness.superFrame);
    advanceAnimationTime(LIFT_SECONDS);
    expect(harness.frameInspection.isHeld).toBe(true);
    harness.overlay.press('Appendi al cavalletto');
    advanceAnimationTime(HANG_SECONDS);
    expect(harness.superFrame.parent).toBe(harness.rack);

    // To reach the brood frames the super and the queen excluder come off.
    expect(harness.hiveInspection.removeNext()).toBe(true);
    advanceAnimationTime(MOVE_SECONDS);
    expect(harness.hiveInspection.removeNext()).toBe(true);
    advanceAnimationTime(MOVE_SECONDS);

    tap(harness, harness.broodFrame);
    advanceAnimationTime(LIFT_SECONDS);
    expect(harness.frameInspection.isHeld).toBe(true);
    harness.overlay.press('Appendi al cavalletto');
    advanceAnimationTime(HANG_SECONDS);
    expect(harness.broodFrame.parent).toBe(harness.rack);

    expect([...harness.frameInspection.framesOut].sort()).toEqual(['brood', 'super']);

    // Closing is blocked on the queen excluder by the brood frame.
    expect(harness.hiveInspection.returnNext()).toBe(false);
    advanceAnimationTime(MOVE_SECONDS);
    expect(harness.blocked).toEqual(['queenExcluder']);

    // The brood frame goes back into its own box.
    tap(harness, harness.broodFrame);
    advanceAnimationTime(LIFT_SECONDS);
    expect(harness.frameInspection.isHeld).toBe(true);
    harness.overlay.press('Rimetti il telaino');
    advanceAnimationTime(UPRIGHT_SECONDS + RETURN_SECONDS);
    expect(harness.broodFrame.parent).toBe(harness.root);
    expect(harness.frameInspection.framesOut.has('brood')).toBe(false);

    // The queen excluder and then the empty super go back.
    expect(harness.hiveInspection.returnNext()).toBe(true);
    advanceAnimationTime(MOVE_SECONDS);
    expect(harness.hiveInspection.returnNext()).toBe(true);
    advanceAnimationTime(MOVE_SECONDS);

    // The inner cover is still blocked by the super frame on the rack.
    expect(harness.hiveInspection.returnNext()).toBe(false);
    advanceAnimationTime(MOVE_SECONDS);
    expect(harness.blocked).toEqual(['queenExcluder', 'innerCover']);

    // The super frame goes back into the super now that it is on the hive.
    tap(harness, harness.superFrame);
    advanceAnimationTime(LIFT_SECONDS);
    expect(harness.frameInspection.isHeld).toBe(true);
    harness.overlay.press('Rimetti il telaino');
    advanceAnimationTime(UPRIGHT_SECONDS + RETURN_SECONDS);
    expect(harness.superFrame.parent).toBe(harness.superGroup);
    expect(harness.frameInspection.framesOut.size).toBe(0);

    // The rest closes as today.
    expect(harness.hiveInspection.returnNext()).toBe(true);
    advanceAnimationTime(MOVE_SECONDS);
    expect(harness.hiveInspection.returnNext()).toBe(true);
    advanceAnimationTime(MOVE_SECONDS);
    expect(harness.hiveInspection.returnNext()).toBe(false);
  });
});

describe('closing while a frame is held (R13.a)', () => {
  it('explains the block when the user taps the inner cover with a super frame in hand', () => {
    const harness = createHarness();

    // Roof and inner cover off, so the super frames are reachable.
    expect(harness.hiveInspection.removeNext()).toBe(true);
    advanceAnimationTime(MOVE_SECONDS);
    expect(harness.hiveInspection.removeNext()).toBe(true);
    advanceAnimationTime(MOVE_SECONDS);

    // A super frame is out of its box and held in the close-up view, which
    // pauses the hive interaction exactly as in the app.
    tap(harness, harness.superFrame);
    advanceAnimationTime(LIFT_SECONDS);
    expect(harness.frameInspection.isHeld).toBe(true);

    // Tapping the removed inner cover still reaches the frames-out check even
    // though a held frame pauses the rest of the hive interaction.
    const resting = harness.innerCover.position.clone();
    harness.aimAt(harness.innerCoverMesh);
    harness.fireHive('pointerdown', pointer());
    harness.fireHive('pointerup', pointer());
    advanceAnimationTime(MOVE_SECONDS);

    expect(harness.blocked).toEqual(['innerCover']);
    expect(harness.innerCover.position.distanceTo(resting)).toBeLessThan(1e-9);

    harness.frameInspection.dispose();
  });
});

describe('depth of field focuses on the held frame (SPEC §12.1, R14.a, end to end)', () => {
  it('follows the first frame in hand, then the last removed component', () => {
    const harness = createHarness();

    // A closed hive has no depth-of-field focus.
    expect(resolvedFocus(harness)).toBeNull();

    // Roof then inner cover come off; the focus follows the last one removed.
    expect(harness.hiveInspection.removeNext()).toBe(true);
    advanceAnimationTime(MOVE_SECONDS);
    const roofFocus = resolvedFocus(harness);
    expect(roofFocus).not.toBeNull();

    expect(harness.hiveInspection.removeNext()).toBe(true);
    advanceAnimationTime(MOVE_SECONDS);
    const componentFocus = resolvedFocus(harness);
    expect(componentFocus).not.toBeNull();
    expect(componentFocus?.equals(roofFocus as Vector3)).toBe(false);

    // Lifting a super frame hands the focus to the comb, in its close-up.
    tap(harness, harness.superFrame);
    advanceAnimationTime(LIFT_SECONDS);
    expect(harness.frameInspection.isHeld).toBe(true);
    const heldFocus = resolvedFocus(harness);
    expect(heldFocus).not.toBeNull();
    expect(heldFocus?.equals(componentFocus as Vector3)).toBe(false);
    expect(heldFocus?.distanceTo(frameCentre(harness.superFrame))).toBeLessThan(1e-6);

    // Hanging it on the rack returns the focus to the last removed component.
    const requestsBeforeHang = harness.renderRequests;
    harness.overlay.press('Appendi al cavalletto');
    advanceAnimationTime(HANG_SECONDS);
    expect(harness.frameInspection.isHeld).toBe(false);
    expect(harness.superFrame.parent).toBe(harness.rack);
    expect(resolvedFocus(harness)?.equals(componentFocus as Vector3)).toBe(true);
    // The focus change draws a frame once, on demand, and then the scene rests.
    expect(harness.renderRequests).toBeGreaterThan(requestsBeforeHang);

    // Taking it back from the rack focuses the comb again.
    tap(harness, harness.superFrame);
    advanceAnimationTime(LIFT_SECONDS);
    expect(harness.frameInspection.isHeld).toBe(true);
    expect(resolvedFocus(harness)?.distanceTo(frameCentre(harness.superFrame))).toBeLessThan(1e-6);

    // Putting it back in its box returns the focus to the component once more.
    const requestsBeforePutBack = harness.renderRequests;
    harness.overlay.press('Rimetti il telaino');
    advanceAnimationTime(UPRIGHT_SECONDS + RETURN_SECONDS);
    expect(harness.frameInspection.isHeld).toBe(false);
    expect(harness.superFrame.parent).toBe(harness.superGroup);
    expect(resolvedFocus(harness)?.equals(componentFocus as Vector3)).toBe(true);
    expect(harness.renderRequests).toBeGreaterThan(requestsBeforePutBack);
  });
});
