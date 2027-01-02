import { beforeEach, describe, expect, it } from 'vitest';
import {
  BoxGeometry,
  Group,
  InstancedMesh,
  Matrix4,
  Mesh,
  MeshBasicMaterial,
  PerspectiveCamera,
  Quaternion,
  Raycaster,
  Vector3,
  type Intersection,
  type Object3D,
} from 'three';
import type { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import {
  advanceAnimationFrames,
  advanceAnimationTime as advanceClock,
  resetAnimationTime,
} from '../../../tests/support/gsap-clock';
import { broodComb, springFrameRole, superComb, type FrameKind } from '../../domain/comb';
import { dimensions, frameBottomInBox, millimetresToMetres } from '../../domain/dimensions';
import { frameRackSlotOffsets } from '../../domain/frame-rack';
import { hiveLayout } from '../../domain/hive';
import {
  BROOD_FRAME_NAME_PREFIX,
  BROOD_FRAME_NODES,
  SUPER_FRAME_NAME_PREFIX,
  SUPER_FRAME_NODES,
} from '../../domain/model-contract';
import type { QualityTier } from '../../domain/quality';
import { createQueenCourt, queenHome } from '../../domain/queen';
import { createRenderScheduler } from '../../core/render-scheduler';
import { t } from '../../core/i18n';
import { COMB_OFFSCREEN_Y } from '../comb/comb';
import type { Overlay } from '../ui/overlay';
import type { LoadedHive } from '../hive/hive';
import type { BeeModels } from '../bees/bees';
import { createFrameInspection, type FrameInspection } from './frame-inspection';

interface Harness {
  inspection: FrameInspection;
  root: Group;
  rack: Group;
  frame: Group;
  /** Additional frames in the box, for extracting more than one. */
  extraFrames: Group[];
  camera: PerspectiveCamera;
  controls: OrbitControls;
  overlay: {
    readonly label: string | null;
    readonly status: string | null;
    readonly actions: readonly string[];
    readonly cellCard: { readonly name: string; readonly explanation: string } | null;
    press(text: string): void;
  };
  readonly renderRequests: number;
  setCanLiftBrood(value: boolean): void;
  setCanLiftSuper(value: boolean): void;
  setCanPutBack(value: boolean): void;
  setTier(value: QualityTier): void;
  setBeeSeconds(value: number): void;
  fire(type: 'pointerdown' | 'pointermove' | 'pointerup', event: PointerEvent): void;
  wheel(deltaY: number, at?: { clientX: number; clientY: number }): void;
  /** Opens the context menu; returns whether the page prevented it. */
  contextMenu(): boolean;
}

const activeInspections: FrameInspection[] = [];

function advanceAnimationTime(seconds: number): void {
  advanceAnimationFrames(
    seconds,
    () => activeInspections.forEach((inspection) => inspection.updateView()),
    () => activeInspections.some((inspection) => inspection.isPreparing),
  );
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

function wheelEvent(deltaY: number, at = { clientX: 400, clientY: 300 }): WheelEvent {
  return { deltaY, ...at, preventDefault: () => {} } as WheelEvent;
}

interface ExtraFrame {
  kind: FrameKind;
  frameNumber: number;
  /** Where the frame sits across the box, to keep it clear of the first one. */
  x?: number;
}

interface HarnessOptions {
  canLiftBrood?: boolean;
  canLiftSuper?: boolean;
  kind?: FrameKind;
  frameNumber?: number;
  extraFrames?: ExtraFrame[];
  tier?: QualityTier;
}

function createHarness(options: HarnessOptions = {}): Harness {
  const {
    canLiftBrood = true,
    canLiftSuper = true,
    kind = 'brood',
    frameNumber = kind === 'super' ? 5 : 4,
    extraFrames: extraSpecs = [],
    tier: initialTier = 'high',
  } = options;

  let tier = initialTier;
  let canBrood = canLiftBrood;
  let canSuper = canLiftSuper;
  let putBackBrood = canLiftBrood;
  let putBackSuper = canLiftSuper;

  const slotYFor = (frameKind: FrameKind, number: number): number =>
    frameKind === 'super'
      ? (hiveLayout().superFrames[number - 1]?.y ?? 0)
      : millimetresToMetres(frameBottomInBox(dimensions.broodBox, dimensions.frameRest));

  const makeFrame = (frameKind: FrameKind, number: number, x: number, z: number): Group => {
    const created = new Group();
    created.name = `${frameKind === 'super' ? SUPER_FRAME_NAME_PREFIX : BROOD_FRAME_NAME_PREFIX}${number}`;
    created.userData.frameNumber = number;
    created.userData.frameKind = frameKind;
    created.position.set(x, slotYFor(frameKind, number), z);

    const bar = new Mesh(new BoxGeometry(0.05, 0.05, 0.4), new MeshBasicMaterial());
    bar.name = frameKind === 'super' ? SUPER_FRAME_NODES.topBar : BROOD_FRAME_NODES.topBar;
    bar.position.set(0, 0.14, 0);
    created.add(bar);
    return created;
  };

  const root = new Group();
  root.name = 'Hive';

  const slotY = slotYFor(kind, frameNumber);
  const frame = makeFrame(kind, frameNumber, 0, 0);
  root.add(frame);

  const extraFrames = extraSpecs.map((spec) => {
    const extra = makeFrame(spec.kind, spec.frameNumber, spec.x ?? 0.1, 0.25);
    root.add(extra);
    return extra;
  });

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

  const rack = new Group();
  rack.name = 'FrameRackStand';
  rack.position.set(1.2, 0, 0);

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
  let status: string | null = null;
  let cellCard: { name: string; explanation: string } | null = null;
  const overlay: Overlay = {
    setStatus(text): void {
      status = text;
    },
    showMessage: () => {},
    showFrameControls(text, nextActions): void {
      label = text;
      actions = new Map(nextActions.map((action) => [action.text, action.onAction]));
    },
    hideFrameControls(): void {
      label = null;
      actions = new Map();
    },
    showCellCard(name, explanation): void {
      cellCard = { name, explanation };
    },
    hideCellCard(): void {
      cellCard = null;
    },
  };

  const listeners = new Map<string, (event: Event) => void>();
  const domElement = {
    getBoundingClientRect: () => ({ left: 0, top: 0, width: 800, height: 600 }),
    addEventListener: (type: string, listener: (event: Event) => void) =>
      listeners.set(type, listener),
    removeEventListener: (type: string) => listeners.delete(type),
    setPointerCapture: () => {},
  } as unknown as HTMLElement;

  let renderRequests = 0;
  // Two-part stand-ins for the bee GLBs, enough to check that bees are
  // instanced, one InstancedMesh per part.
  let beeSeconds = 0;
  const beeModels: BeeModels = {
    advance: () => {},
    pause: () => {},
    get seconds() {
      return beeSeconds;
    },
    parts: {
      worker: [
        {
          geometry: new BoxGeometry(0.002, 0.003, 0.01),
          material: new MeshBasicMaterial(),
        },
        {
          geometry: new BoxGeometry(0.001, 0.002, 0.008),
          material: new MeshBasicMaterial(),
        },
      ],
      drone: [
        {
          geometry: new BoxGeometry(0.003, 0.004, 0.014),
          material: new MeshBasicMaterial(),
        },
        {
          geometry: new BoxGeometry(0.002, 0.003, 0.011),
          material: new MeshBasicMaterial(),
        },
      ],
      queen: [
        { geometry: new BoxGeometry(0.003, 0.004, 0.018), material: new MeshBasicMaterial() },
        { geometry: new BoxGeometry(0.002, 0.003, 0.01), material: new MeshBasicMaterial() },
      ],
    },
  };
  const inspection = createFrameInspection({
    hive,
    rack,
    camera,
    controls,
    domElement,
    overlay,
    canLiftBrood: () => canBrood,
    canLiftSuper: () => canSuper,
    canPutBack: (frameKind) => (frameKind === 'super' ? putBackSuper : putBackBrood),
    getQualityTier: () => tier,
    beeModels,
    requestRender: () => {
      renderRequests += 1;
    },
  });
  activeInspections.push(inspection);

  return {
    inspection,
    root,
    rack,
    frame,
    extraFrames,
    camera,
    controls,
    setCanLiftBrood(value: boolean): void {
      canBrood = value;
    },
    setCanLiftSuper(value: boolean): void {
      canSuper = value;
    },
    setCanPutBack(value: boolean): void {
      putBackBrood = value;
      putBackSuper = value;
    },
    setTier(value: QualityTier): void {
      tier = value;
    },
    setBeeSeconds(value: number): void {
      beeSeconds = value;
    },
    overlay: {
      get label(): string | null {
        return label;
      },
      get status(): string | null {
        return status;
      },
      get actions(): readonly string[] {
        return [...actions.keys()];
      },
      get cellCard(): { readonly name: string; readonly explanation: string } | null {
        return cellCard;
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
    wheel(deltaY, at): void {
      listeners.get('wheel')?.(wheelEvent(deltaY, at));
    },
    contextMenu(): boolean {
      let prevented = false;
      const event = { preventDefault: () => (prevented = true) } as unknown as Event;
      listeners.get('contextmenu')?.(event);
      return prevented;
    },
  };
}

function liftFrame(harness: Harness): void {
  harness.fire('pointerdown', pointer({}));
  harness.fire('pointerup', pointer({}));
}

function tap(harness: Harness, overrides: Partial<PointerEvent> = {}): void {
  harness.fire('pointerdown', pointer(overrides));
  harness.fire('pointerup', pointer(overrides));
}

/** Aims the close-up camera at one cell instance, from the face it opens on. */
function aimAtCellInstance(
  harness: Harness,
  content: string,
  face: 'front' | 'back' = 'front',
  frame: Object3D = harness.frame,
): void {
  const comb = frame.getObjectByName('Comb');
  const mesh = comb?.getObjectByName(`Comb_${content}_${face}`);
  if (!(mesh instanceof InstancedMesh)) {
    throw new Error(`The held frame has no ${content} cells on its ${face} face.`);
  }
  const matrix = new Matrix4();
  mesh.getMatrixAt(0, matrix);
  const local = new Vector3().setFromMatrixPosition(matrix);

  harness.root.updateWorldMatrix(true, true);
  mesh.updateWorldMatrix(true, false);
  const world = mesh.localToWorld(local.clone());
  const normal = new Vector3(1, 0, 0).transformDirection(mesh.matrixWorld).normalize();

  harness.camera.position.copy(world).addScaledVector(normal, 0.12);
  harness.camera.up.set(0, 1, 0);
  harness.camera.lookAt(world);
  harness.camera.updateMatrixWorld(true);
}

/** Aims the close-up camera at any object, like the rack tests do. */
function aimAtObject(harness: Harness, object: Object3D): void {
  harness.root.updateWorldMatrix(true, true);
  harness.rack.updateWorldMatrix(true, true);
  object.updateWorldMatrix(true, false);
  const world = object.getWorldPosition(new Vector3());
  harness.camera.position.copy(world).add(new Vector3(0, 0.05, 1));
  harness.camera.lookAt(world);
  harness.camera.updateMatrixWorld(true);
}

/** The first pollen colour present on the held comb, for the pollen card test. */
function pollenContent(harness: Harness): string {
  const comb = harness.frame.getObjectByName('Comb');
  for (const content of ['pollenAmber', 'pollenOlive', 'pollenRust']) {
    if (comb?.getObjectByName(`Comb_${content}_front`)) {
      return content;
    }
  }
  throw new Error('The held frame has no pollen.');
}

function rotationAxis(value: { x: number; y: number; z: number }): Vector3 {
  return new Vector3(value.x, value.y, value.z).normalize();
}

const LIFT_SECONDS = 0.8;
const UPRIGHT_SECONDS = 0.3;
const RETURN_SECONDS = 0.7;
const TURN_SECONDS = 0.6;
const HANG_SECONDS = UPRIGHT_SECONDS + RETURN_SECONDS;

beforeEach(() => {
  resetAnimationTime();
  activeInspections.length = 0;
});

/** Names of the bee swarms a frame shows right now. */
function shownBees(frame: Object3D): string[] {
  return ['Bees_front', 'Bees_back'].filter((name) => frame.getObjectByName(name)?.visible);
}

/** The cells a comb face draws right now. */
function drawnCells(face: Object3D | undefined): number {
  let cells = 0;
  face?.traverseVisible((child) => {
    if (child instanceof InstancedMesh) cells += child.count;
  });
  return cells;
}

describe('lifting each of the ten brood frames', () => {
  for (let frameNumber = 1; frameNumber <= dimensions.broodBox.frameCount; frameNumber += 1) {
    it(`shows the comb of frame ${frameNumber} (R2, end to end)`, () => {
      const harness = createHarness({ frameNumber });
      const role = springFrameRole(frameNumber);

      liftFrame(harness);
      advanceAnimationTime(LIFT_SECONDS);

      expect(harness.inspection.isHeld).toBe(true);
      expect(harness.frame.parent?.name).toBe('HeldBroodFrame');

      const comb = harness.frame.getObjectByName('Comb');
      expect(comb, `frame ${frameNumber} shows its comb`).toBeDefined();
      const has = (content: string): boolean =>
        comb?.getObjectByName(`Comb_${content}_front`) !== undefined;

      expect(has('empty'), `frame ${frameNumber} has cells`).toBe(true);
      if (role === 'side') {
        expect(has('honey'), `side frame ${frameNumber} stays empty`).toBe(false);
        expect(has('cappedBrood')).toBe(false);
        expect(has('undrawnFoundation'), `side frame ${frameNumber} is partly drawn`).toBe(true);
      } else if (role === 'stores') {
        expect(has('honey'), `stores frame ${frameNumber} holds honey`).toBe(true);
        expect(has('cappedBrood'), `stores frame ${frameNumber} has no brood`).toBe(false);
        expect(has('droneBrood'), `stores frame ${frameNumber} has no drone brood`).toBe(false);
        expect(has('queenCup'), `stores frame ${frameNumber} has no queen cups`).toBe(false);
        expect(has('egg')).toBe(false);
      } else {
        for (const content of [
          'egg',
          'youngLarva',
          'matureLarva',
          'cappedBrood',
          'droneBrood',
          'queenCup',
          'nectar',
          'honey',
        ]) {
          expect(has(content), `brood frame ${frameNumber} misses ${content}`).toBe(true);
        }
        expect(
          has('pollenAmber') || has('pollenOlive') || has('pollenRust'),
          `brood frame ${frameNumber} has a pollen ring`,
        ).toBe(true);
      }

      harness.inspection.dispose();
    });
  }
});

describe('lifting a brood frame', () => {
  it('lifts a frame by tapping its top bar, shows its label and the buttons', () => {
    const harness = createHarness();

    liftFrame(harness);
    expect(harness.inspection.isAnimating).toBe(true);
    expect(harness.inspection.isHeld).toBe(true);

    advanceAnimationTime(LIFT_SECONDS);
    expect(harness.inspection.isAnimating).toBe(false);
    expect(harness.overlay.label).toBe('Nido — telaino 4 di 10');
    expect(harness.overlay.actions).toEqual([
      'Gira',
      'Appendi al cavalletto',
      'Rimetti il telaino',
    ]);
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
    const harness = createHarness({ canLiftBrood: false });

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

describe('identifying cells on a held frame (R15)', () => {
  it.each(['mouse', 'touch'] as const)(
    'identifies an egg, a capped cell and a pollen cell with a %s pointer (R15.a, end to end)',
    (pointerType) => {
      const harness = createHarness({ frameNumber: 4 });
      liftFrame(harness);
      advanceAnimationTime(LIFT_SECONDS);
      expect(harness.overlay.cellCard).toBeNull();

      aimAtCellInstance(harness, 'egg');
      const before = harness.renderRequests;
      tap(harness, { pointerType });
      expect(harness.overlay.cellCard?.name).toBe('Uovo');
      expect(harness.overlay.cellCard?.explanation).not.toBe('');
      expect(harness.renderRequests).toBeGreaterThan(before);

      aimAtCellInstance(harness, 'cappedBrood');
      tap(harness, { pointerType });
      expect(harness.overlay.cellCard?.name).toBe('Covata opercolata');

      aimAtCellInstance(harness, pollenContent(harness));
      tap(harness, { pointerType });
      expect(harness.overlay.cellCard?.name).toBe('Polline');
      expect(harness.overlay.cellCard?.explanation).not.toBe('');

      harness.inspection.dispose();
    },
  );

  it('identifies a larva as "Larva di operaia" on a touch tap (R15.a)', () => {
    const harness = createHarness({ frameNumber: 4 });
    liftFrame(harness);
    advanceAnimationTime(LIFT_SECONDS);

    aimAtCellInstance(harness, 'youngLarva');
    tap(harness, { pointerType: 'touch' });
    expect(harness.overlay.cellCard?.name).toBe('Larva di operaia');
    expect(harness.overlay.cellCard?.explanation).toMatch(/pappa reale/i);

    harness.inspection.dispose();
  });

  it('does not identify a frame still in the hive while another frame is held', () => {
    const harness = createHarness({
      frameNumber: 4,
      extraFrames: [{ kind: 'brood', frameNumber: 7, x: -0.15 }],
    });
    liftFrame(harness);
    advanceAnimationTime(LIFT_SECONDS);
    aimAtCellInstance(harness, 'cappedBrood');
    tap(harness);
    expect(harness.overlay.cellCard).not.toBeNull();

    const other = harness.extraFrames[0];
    if (!other) {
      throw new Error('The harness has no second frame.');
    }
    const topBar = other.getObjectByName(BROOD_FRAME_NODES.topBar);
    if (!topBar) {
      throw new Error('The second frame has no top bar.');
    }
    aimAtObject(harness, topBar);
    tap(harness);

    expect(harness.overlay.cellCard).toBeNull();
    expect(harness.inspection.isHeld).toBe(true);

    harness.inspection.dispose();
  });

  it('does not identify a frame on the rack while another frame is held', () => {
    const harness = createHarness({
      frameNumber: 4,
      extraFrames: [{ kind: 'brood', frameNumber: 7, x: -0.15 }],
    });

    liftFrame(harness);
    advanceAnimationTime(LIFT_SECONDS);
    harness.overlay.press('Appendi al cavalletto');
    advanceAnimationTime(HANG_SECONDS);

    const other = harness.extraFrames[0];
    if (!other) {
      throw new Error('The harness has no second frame.');
    }
    const topBar = other.getObjectByName(BROOD_FRAME_NODES.topBar);
    if (!topBar) {
      throw new Error('The second frame has no top bar.');
    }
    aimAtObject(harness, topBar);
    liftFrame(harness);
    advanceAnimationTime(LIFT_SECONDS);
    expect(harness.inspection.isHeld).toBe(true);

    aimAtCellInstance(harness, 'cappedBrood', 'front', other);
    tap(harness);
    expect(harness.overlay.cellCard).not.toBeNull();

    const picker = harness.frame.getObjectByName('RackCombPicker');
    if (!picker) {
      throw new Error('The hanging frame has no comb picker.');
    }
    aimAtObject(harness, picker);
    tap(harness);

    expect(harness.overlay.cellCard).toBeNull();
    expect(harness.frame.parent).toBe(harness.rack);
    expect(harness.inspection.isHeld).toBe(true);

    harness.inspection.dispose();
  });

  it('shows no card on a frame still in the hive or one on the rack (settled)', () => {
    // A frame in its box has no comb to identify; tapping it does nothing here.
    const inHive = createHarness({ canLiftBrood: false });
    const topBar = inHive.frame.getObjectByName(BROOD_FRAME_NODES.topBar);
    if (!topBar) {
      throw new Error('The frame has no top bar.');
    }
    aimAtObject(inHive, topBar);
    tap(inHive);
    advanceAnimationTime(LIFT_SECONDS);
    expect(inHive.inspection.isHeld).toBe(false);
    expect(inHive.overlay.cellCard).toBeNull();
    inHive.inspection.dispose();

    // A frame on the rack keeps its comb, but touching it takes it back into
    // the hand instead of identifying a cell.
    const harness = createHarness({ frameNumber: 4 });
    liftFrame(harness);
    advanceAnimationTime(LIFT_SECONDS);
    aimAtCellInstance(harness, 'cappedBrood');
    tap(harness);
    expect(harness.overlay.cellCard?.name).toBe('Covata opercolata');

    harness.overlay.press('Appendi al cavalletto');
    advanceAnimationTime(HANG_SECONDS);
    expect(harness.overlay.cellCard).toBeNull();

    const picker = harness.frame.getObjectByName('RackCombPicker');
    if (!picker) {
      throw new Error('The hanging frame has no comb picker.');
    }
    aimAtObject(harness, picker);
    tap(harness);
    expect(harness.overlay.cellCard).toBeNull();
    advanceAnimationTime(LIFT_SECONDS);
    expect(harness.inspection.isHeld).toBe(true);
    expect(harness.overlay.cellCard).toBeNull();

    harness.inspection.dispose();
  });

  it('hides the card when the held frame turns or goes back', () => {
    const harness = createHarness({ frameNumber: 4 });
    liftFrame(harness);
    advanceAnimationTime(LIFT_SECONDS);

    aimAtCellInstance(harness, 'cappedBrood');
    tap(harness);
    expect(harness.overlay.cellCard).not.toBeNull();

    harness.overlay.press('Gira');
    advanceAnimationTime(TURN_SECONDS);
    expect(harness.overlay.cellCard).toBeNull();

    aimAtCellInstance(harness, 'cappedBrood', 'back');
    tap(harness);
    expect(harness.overlay.cellCard).not.toBeNull();

    harness.overlay.press('Rimetti il telaino');
    advanceAnimationTime(UPRIGHT_SECONDS + RETURN_SECONDS);
    expect(harness.overlay.cellCard).toBeNull();

    harness.inspection.dispose();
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

describe('moving the close-up view of a held frame (SPEC §6.3)', () => {
  type Point = readonly [number, number];
  const finger = (id: number, [clientX, clientY]: Point): PointerEvent =>
    pointer({ pointerId: id, isPrimary: id === 1, clientX, clientY });

  function heldHarness(): Harness {
    const harness = createHarness();
    liftFrame(harness);
    advanceAnimationTime(LIFT_SECONDS);
    return harness;
  }

  const pivotOf = (harness: Harness): Object3D => harness.frame.parent as Object3D;

  /** The point in the middle of the view, in the axes of the held frame. */
  function centreOnFrame(harness: Harness): Vector3 {
    const pivot = pivotOf(harness);
    pivot.updateWorldMatrix(true, false);
    return pivot.worldToLocal(harness.controls.target.clone());
  }

  /** The point of the near comb face under a point of the page, in frame axes. */
  function combUnder(harness: Harness, [x, y]: Point): Vector3 {
    const { camera } = harness;
    camera.updateMatrixWorld(true);
    const pivot = pivotOf(harness);
    pivot.updateWorldMatrix(true, false);
    const eye = pivot.worldToLocal(camera.position.clone());
    const through = new Vector3((x / 800) * 2 - 1, 1 - (y / 600) * 2, 0.5).unproject(camera);
    const ray = pivot.worldToLocal(through).sub(eye);
    const { midribThickness, cellDepth } = dimensions.comb;
    const face = Math.sign(eye.x) * millimetresToMetres(midribThickness / 2 + cellDepth);
    return eye.clone().addScaledVector(ray, (face - eye.x) / ray.x);
  }

  function rightDrag(harness: Harness, from: Point, to: Point): void {
    const at = ([clientX, clientY]: Point): PointerEvent =>
      pointer({ button: 2, clientX, clientY });
    harness.fire('pointerdown', at(from));
    harness.fire('pointermove', at(to));
    harness.fire('pointerup', at(to));
  }

  const distance = (harness: Harness): number =>
    harness.camera.position.distanceTo(harness.controls.target);

  it('keeps the comb under the pointer while the wheel zooms', () => {
    const harness = heldHarness();
    const before = combUnder(harness, [520, 240]);

    for (let index = 0; index < 4; index += 1) {
      harness.wheel(-100, { clientX: 520, clientY: 240 });
    }

    expect(centreOnFrame(harness).length()).toBeGreaterThan(0.01);
    expect(combUnder(harness, [520, 240]).distanceTo(before)).toBeLessThan(1e-6);
  });

  it('follows two fingers that move and pinch in one gesture, without turning the frame', () => {
    const harness = heldHarness();
    const before = combUnder(harness, [400, 300]);
    const start = distance(harness);

    harness.fire('pointerdown', finger(1, [350, 300]));
    harness.fire('pointerdown', finger(2, [450, 300]));
    harness.fire('pointermove', finger(1, [380, 330]));
    harness.fire('pointermove', finger(2, [500, 330]));

    expect(combUnder(harness, [440, 330]).distanceTo(before)).toBeLessThan(1e-6);
    expect(distance(harness)).toBeCloseTo((start * 100) / 120, 6);
    expect(pivotOf(harness).quaternion.angleTo(new Quaternion())).toBe(0);
  });

  it('does not drift away from the closest zoom while two fingers pan', () => {
    const harness = heldHarness();
    for (let index = 0; index < 20; index += 1) harness.wheel(-500);
    const nearest = distance(harness);

    harness.fire('pointerdown', finger(1, [350, 300]));
    harness.fire('pointerdown', finger(2, [450, 300]));
    for (let x = 5; x <= 60; x += 5) {
      harness.fire('pointermove', finger(1, [350 + x, 300]));
      harness.fire('pointermove', finger(2, [450 + x, 300]));
    }

    expect(distance(harness)).toBeCloseTo(nearest, 9);
    expect(centreOnFrame(harness).length()).toBeGreaterThan(0.01);
  });

  it('turns and taps with one finger right after a two-finger gesture', () => {
    const harness = heldHarness();
    harness.fire('pointerdown', finger(1, [350, 300]));
    harness.fire('pointerdown', finger(2, [450, 300]));
    harness.fire('pointermove', finger(2, [460, 310]));
    harness.fire('pointerup', finger(2, [460, 310]));

    // The finger left down neither turns the frame nor moves the view.
    const view = harness.controls.target.clone();
    harness.fire('pointermove', finger(1, [300, 250]));
    harness.fire('pointerup', finger(1, [300, 250]));
    expect(pivotOf(harness).quaternion.angleTo(new Quaternion())).toBe(0);
    expect(harness.controls.target.distanceTo(view)).toBe(0);

    aimAtCellInstance(harness, 'cappedBrood');
    tap(harness);
    expect(harness.overlay.cellCard?.name).toBe('Covata opercolata');

    harness.fire('pointerdown', finger(1, [400, 300]));
    harness.fire('pointermove', finger(1, [450, 300]));
    harness.fire('pointerup', finger(1, [450, 300]));
    expect(pivotOf(harness).quaternion.angleTo(new Quaternion())).toBeCloseTo(0.4, 6);
  });

  it('goes on with the two fingers left when a third is lifted', () => {
    const harness = heldHarness();
    harness.fire('pointerdown', finger(1, [350, 300]));
    harness.fire('pointerdown', finger(2, [450, 300]));
    harness.fire('pointerdown', finger(3, [600, 500]));
    harness.fire('pointerup', finger(1, [350, 300]));
    expect(centreOnFrame(harness).length()).toBeLessThan(1e-9);

    const before = combUnder(harness, [525, 400]);
    harness.fire('pointermove', finger(2, [470, 300]));
    harness.fire('pointermove', finger(3, [620, 500]));
    expect(combUnder(harness, [545, 400]).distanceTo(before)).toBeLessThan(1e-6);
  });

  it('moves the view with the right button, without a menu, a turn or a card', () => {
    const harness = createHarness();
    expect(harness.contextMenu()).toBe(false);
    liftFrame(harness);
    advanceAnimationTime(LIFT_SECONDS);
    const before = combUnder(harness, [400, 300]);
    const start = distance(harness);

    rightDrag(harness, [400, 300], [450, 280]);

    expect(harness.contextMenu()).toBe(true);
    expect(combUnder(harness, [450, 280]).distanceTo(before)).toBeLessThan(1e-6);
    expect(distance(harness)).toBeCloseTo(start, 9);
    expect(pivotOf(harness).quaternion.angleTo(new Quaternion())).toBe(0);

    rightDrag(harness, [400, 300], [400, 300]);
    expect(harness.overlay.cellCard).toBeNull();
    // Released: the pointer moves nothing any more.
    const view = harness.controls.target.clone();
    harness.fire('pointermove', pointer({ clientX: 100 }));
    expect(harness.controls.target.distanceTo(view)).toBe(0);
  });

  it('keeps the middle of the view and the focus on the frame however it is turned', () => {
    const harness = heldHarness();
    rightDrag(harness, [400, 300], [300, 220]);
    const point = centreOnFrame(harness);
    expect(point.length()).toBeGreaterThan(0.05);
    const halfHeight = millimetresToMetres(dimensions.broodBox.frameHeight) / 2;
    const halfWidth = millimetresToMetres(dimensions.broodBox.frameWidth) / 2;

    for (let index = 0; index < 24; index += 1) {
      harness.fire('pointerdown', pointer({}));
      harness.fire('pointermove', pointer({ clientX: 433, clientY: 320 }));
      harness.fire('pointerup', pointer({ clientX: 433, clientY: 320 }));
      expect(centreOnFrame(harness).distanceTo(point)).toBeLessThan(1e-9);
      expect(harness.inspection.focusPoint?.distanceTo(harness.controls.target)).toBeLessThan(1e-9);
    }

    for (let index = 0; index < 24; index += 1) {
      harness.fire('pointerdown', pointer({}));
      harness.fire('pointermove', pointer({ clientX: 433, clientY: 320 }));
      harness.fire('pointerup', pointer({ clientX: 433, clientY: 320 }));
      rightDrag(harness, [100, 100], index % 2 === 0 ? [700, 500] : [100, 500]);
      const { x, y, z } = centreOnFrame(harness);
      expect(Math.abs(x)).toBeLessThan(1e-9);
      expect(Math.abs(y)).toBeLessThanOrEqual(halfHeight + 1e-9);
      expect(Math.abs(z)).toBeLessThanOrEqual(halfWidth + 1e-9);
    }
  });

  /** Whether the near plane of the camera cuts the frame, its bees or its lugs. */
  function cutsFrame(harness: Harness): boolean {
    const { camera } = harness;
    const { comb, droneBee, broodBox } = dimensions;
    const standing = comb.droneCappingHeight + droneBee.bodyHeight + droneBee.furLength;
    const half = new Vector3(
      comb.midribThickness / 2 + comb.cellDepth + standing,
      broodBox.frameHeight / 2,
      broodBox.topBarLength / 2,
    ).multiplyScalar(millimetresToMetres(1));
    camera.updateMatrixWorld(true);
    pivotOf(harness).updateWorldMatrix(true, false);
    const inside = (world: Vector3): boolean => {
      const { x, y, z } = pivotOf(harness).worldToLocal(world);
      const slack = 1e-9;
      return (
        Math.abs(x) < half.x - slack && Math.abs(y) < half.y - slack && Math.abs(z) < half.z - slack
      );
    };
    if (inside(camera.position.clone())) return true;
    for (let x = -1; x <= 1; x += 0.25) {
      for (let y = -1; y <= 1; y += 0.25) {
        if (inside(new Vector3(x, y, -1).unproject(camera))) return true;
      }
    }
    return false;
  }

  /** The closest zoom, with the view moved towards one corner of the frame. */
  function closeOffCentre(harness: Harness, [x, y]: Point): void {
    for (let index = 0; index < 20; index += 1) harness.wheel(-500);
    for (let index = 0; index < 4; index += 1) rightDrag(harness, [400, 300], [400 + x, 300 + y]);
  }

  const CORNERS: Point[] = [
    [0, 0],
    [-90, 0],
    [90, 0],
    [-300, -200],
    [300, 200],
  ];

  for (const corner of CORNERS) {
    it(`never puts the camera in the frame as it turns, view moved by ${corner.join(', ')}`, () => {
      const harness = heldHarness();
      closeOffCentre(harness, corner);
      const point = centreOnFrame(harness);
      const close = distance(harness);
      let farthest = close;
      let cuts = 0;

      // A full turn in small steps, tipping the frame a little as it goes.
      const turn = (deltaX: number, deltaY: number): void => {
        harness.fire('pointerdown', pointer({}));
        harness.fire('pointermove', pointer({ clientX: 400 + deltaX, clientY: 300 + deltaY }));
        harness.fire('pointerup', pointer({ clientX: 400 + deltaX, clientY: 300 + deltaY }));
        if (cutsFrame(harness)) cuts += 1;
        farthest = Math.max(farthest, distance(harness));
      };
      for (let index = 0; index < 200; index += 1) turn(4, 0);
      for (let index = 0; index < 400; index += 1) turn(4, 3);

      expect(cuts).toBe(0);
      expect(farthest).toBeGreaterThan(close);
      expect(centreOnFrame(harness).distanceTo(point)).toBeLessThan(1e-9);
    });
  }

  it('goes back to the chosen distance once the frame is past edge-on', () => {
    const harness = heldHarness();
    closeOffCentre(harness, [-90, 0]);
    const close = distance(harness);
    const turnBy = (degrees: number): void => {
      const clientX = 400 + (degrees * Math.PI) / 180 / 0.008;
      harness.fire('pointerdown', pointer({}));
      harness.fire('pointermove', pointer({ clientX }));
      harness.fire('pointerup', pointer({ clientX }));
    };
    turnBy(90);
    expect(distance(harness)).toBeGreaterThan(close);
    turnBy(90);
    expect(distance(harness)).toBeCloseTo(close, 9);
  });

  for (const button of ['Gira', 'Appendi al cavalletto', 'Rimetti il telaino']) {
    it(`keeps the camera out of the frame while «${button}» turns it`, () => {
      for (const tilt of [0, 100, 190, 300]) {
        const harness = heldHarness();
        closeOffCentre(harness, [-300, -200]);
        harness.fire('pointerdown', pointer({}));
        harness.fire('pointermove', pointer({ clientX: 400 + tilt, clientY: 340 }));
        harness.fire('pointerup', pointer({ clientX: 400 + tilt, clientY: 340 }));

        harness.overlay.press(button);
        const seconds = button === 'Gira' ? TURN_SECONDS : UPRIGHT_SECONDS;
        for (let time = 0; time < seconds - 0.02; time += 0.02) {
          advanceAnimationTime(0.02);
          expect(cutsFrame(harness)).toBe(false);
        }
        harness.inspection.dispose();
        activeInspections.length = 0;
      }
    });
  }

  it('centres the view on «Gira», keeping the zoom', () => {
    const harness = heldHarness();
    harness.wheel(-300, { clientX: 500, clientY: 250 });
    const zoomed = distance(harness);

    harness.overlay.press('Gira');
    advanceAnimationTime(TURN_SECONDS);

    expect(centreOnFrame(harness).length()).toBeLessThan(1e-9);
    expect(distance(harness)).toBeCloseTo(zoomed, 9);
  });

  for (const button of ['Appendi al cavalletto', 'Rimetti il telaino']) {
    it(`restores the saved camera from a moved view on «${button}», then lifts centred`, () => {
      const harness = createHarness();
      const camera = harness.camera.position.clone();
      const target = harness.controls.target.clone();
      liftFrame(harness);
      advanceAnimationTime(LIFT_SECONDS);
      harness.wheel(-300);
      rightDrag(harness, [400, 300], [300, 220]);

      harness.overlay.press(button);
      advanceAnimationTime(HANG_SECONDS);

      expect(harness.inspection.isHeld).toBe(false);
      expect(harness.camera.position.distanceTo(camera)).toBeLessThan(1e-6);
      expect(harness.controls.target.distanceTo(target)).toBeLessThan(1e-6);

      expect(harness.inspection.liftNextFrame()).toBe(true);
      advanceAnimationTime(LIFT_SECONDS);
      expect(centreOnFrame(harness).length()).toBeLessThan(1e-9);
    });
  }

  it('explains the gestures on screen only while a frame is in hand', () => {
    const harness = heldHarness();
    expect(harness.overlay.status).toBe(t('frame.hint'));
    expect(harness.overlay.status).toContain('due dita');
    expect(harness.overlay.status).toContain('tasto destro');

    harness.overlay.press('Rimetti il telaino');
    advanceAnimationTime(HANG_SECONDS);
    expect(harness.overlay.status).toBe(t('scene.hint'));
  });
});

describe('lifting a super frame', () => {
  it('lifts a central super frame with fresh nectar and capped honey, then puts it back (R3, R8.a)', () => {
    const harness = createHarness({ kind: 'super', frameNumber: 5 });
    const slot = harness.frame.position.clone();

    liftFrame(harness);
    advanceAnimationTime(LIFT_SECONDS);

    expect(harness.inspection.isHeld).toBe(true);
    expect(harness.frame.parent?.name).toBe('HeldSuperFrame');
    expect(harness.overlay.label).toBe('Melario — telaino 5 di 9');

    const comb = harness.frame.getObjectByName('Comb');
    expect(comb, 'the super frame shows its comb').toBeDefined();
    expect(comb?.getObjectByName('Comb_nectar_front')).toBeDefined();
    expect(comb?.getObjectByName('Comb_honey_front')).toBeDefined();
    for (const brood of [
      'egg',
      'youngLarva',
      'matureLarva',
      'cappedBrood',
      'droneBrood',
      'queenCup',
    ]) {
      expect(comb?.getObjectByName(`Comb_${brood}_front`), `super frame has no ${brood}`).toBe(
        undefined,
      );
    }

    harness.overlay.press('Rimetti il telaino');
    advanceAnimationTime(UPRIGHT_SECONDS + RETURN_SECONDS);

    expect(harness.inspection.isHeld).toBe(false);
    expect(harness.frame.parent).toBe(harness.root);
    expect(harness.frame.position.distanceTo(slot)).toBeLessThan(1e-9);
    expect(harness.frame.getObjectByName('Comb')).toBeUndefined();
  });

  it('does not lift a super frame while the inner cover is on (R8)', () => {
    const harness = createHarness({ kind: 'super', canLiftSuper: false });

    liftFrame(harness);
    advanceAnimationTime(LIFT_SECONDS);

    expect(harness.inspection.isHeld).toBe(false);
    expect(harness.inspection.isAnimating).toBe(false);
  });
});

describe('the frame rack', () => {
  /** Aims the close-up camera at one object so a tap ray hits it in the centre. */
  function aimAt(harness: Harness, object: Object3D): void {
    harness.root.updateWorldMatrix(true, true);
    harness.rack.updateWorldMatrix(true, true);
    object.updateWorldMatrix(true, false);
    const world = object.getWorldPosition(new Vector3());
    harness.camera.position.copy(world).add(new Vector3(0, 0.05, 1));
    harness.camera.lookAt(world);
    harness.camera.updateMatrixWorld(true);
  }

  function aimAtFrame(harness: Harness, frame: Group): void {
    const topBar = frame.getObjectByName(
      frame.userData.frameKind === 'super' ? SUPER_FRAME_NODES.topBar : BROOD_FRAME_NODES.topBar,
    );
    if (!topBar) {
      throw new Error('The frame has no top bar.');
    }
    aimAt(harness, topBar);
  }

  function hangHeldFrame(harness: Harness): void {
    harness.overlay.press('Appendi al cavalletto');
    advanceAnimationTime(HANG_SECONDS);
  }

  it('hangs a held frame on the rack so another frame can be extracted (R11.a)', () => {
    const harness = createHarness({
      extraFrames: [{ kind: 'brood', frameNumber: 7, x: -0.15 }],
    });

    liftFrame(harness);
    advanceAnimationTime(LIFT_SECONDS);
    expect(harness.overlay.actions).toContain('Appendi al cavalletto');

    harness.overlay.press('Appendi al cavalletto');
    expect(harness.inspection.isAnimating).toBe(true);
    advanceAnimationTime(HANG_SECONDS);

    expect(harness.inspection.isHeld).toBe(false);
    expect(harness.inspection.isAnimating).toBe(false);
    expect(harness.overlay.label).toBeNull();
    expect(harness.frame.parent).toBe(harness.rack);
    // The hanging frame keeps its comb on show (R11).
    expect(harness.frame.getObjectByName('Comb')).toBeDefined();
    // It hangs in the first free slot.
    expect(harness.frame.position.z).toBeCloseTo(
      millimetresToMetres(frameRackSlotOffsets()[0] ?? 0),
      9,
    );

    // With the hand free, a second frame of the same box comes out.
    const second = harness.extraFrames[0];
    if (!second) {
      throw new Error('The harness has no second frame.');
    }
    aimAtFrame(harness, second);
    liftFrame(harness);
    advanceAnimationTime(LIFT_SECONDS);

    expect(harness.inspection.isHeld).toBe(true);
    expect(second.parent?.name).toBe('HeldBroodFrame');
  });

  it('keeps full worker models only in the hand, not on the rack (ADR 0005)', () => {
    const harness = createHarness();
    expect(harness.inspection.beesInView()).toBe(false);

    liftFrame(harness);
    advanceAnimationTime(LIFT_SECONDS);
    expect(harness.inspection.beesInView()).toBe(true);
    expect(harness.frame.getObjectByName('Bees_front')).toBeDefined();

    harness.overlay.press('Appendi al cavalletto');
    advanceAnimationTime(HANG_SECONDS);
    expect(harness.inspection.isHeld).toBe(false);
    expect(harness.inspection.beesInView()).toBe(false);

    // The racked comb stays on show, but without the full bee swarm until the
    // level-of-detail slice adds the simplified bees (SPEC §5.2).
    expect(harness.frame.getObjectByName('Comb')).toBeDefined();
    for (const x of [10, -10]) {
      harness.camera.position.set(x, 0, 0);
      harness.inspection.updateView();
      expect(shownBees(harness.frame)).toEqual([]);
    }

    harness.inspection.dispose();
  });

  it('shows the same bees again when a frame comes back from the rack', () => {
    const harness = createHarness();
    liftFrame(harness);
    advanceAnimationTime(LIFT_SECONDS);
    const swarm = harness.frame.getObjectByName('Bees_front');
    harness.overlay.press('Appendi al cavalletto');
    advanceAnimationTime(HANG_SECONDS);

    expect(harness.inspection.liftNextFrame()).toBe(true);
    advanceAnimationTime(LIFT_SECONDS);
    harness.inspection.updateView();

    expect(harness.frame.getObjectByName('Bees_front')).toBe(swarm);
    expect(shownBees(harness.frame)).toHaveLength(1);
    harness.inspection.dispose();
  });

  it('swaps the bees with the face on «Gira» and frees them on the way back', () => {
    const harness = createHarness();
    liftFrame(harness);
    advanceAnimationTime(LIFT_SECONDS);
    harness.inspection.updateView();
    const before = shownBees(harness.frame);
    expect(before).toHaveLength(1);

    harness.overlay.press('Gira');
    advanceAnimationTime(TURN_SECONDS);
    harness.inspection.updateView();
    const after = shownBees(harness.frame);
    expect(after).toHaveLength(1);
    expect(after).not.toEqual(before);

    let disposed = 0;
    harness.frame.traverse((object) => {
      if (object instanceof InstancedMesh && object.name.startsWith('BeePart_')) {
        object.addEventListener('dispose', () => {
          disposed += 1;
        });
      }
    });
    harness.overlay.press('Rimetti il telaino');
    advanceAnimationTime(HANG_SECONDS);
    expect(harness.inspection.beesInView()).toBe(false);
    expect(harness.frame.getObjectByName('Bees_front')).toBeUndefined();
    // Two parts for each kind of bee on the two faces, each freed exactly once.
    expect(disposed).toBe(8);
    harness.inspection.dispose();
  });

  it('takes a frame off the rack back into the hand and returns it to its own slot (R11.b, R12.a)', () => {
    const harness = createHarness();
    const slot = harness.frame.position.clone();

    liftFrame(harness);
    advanceAnimationTime(LIFT_SECONDS);
    hangHeldFrame(harness);
    expect(harness.frame.parent).toBe(harness.rack);

    aimAtFrame(harness, harness.frame);
    liftFrame(harness);
    advanceAnimationTime(LIFT_SECONDS);

    expect(harness.inspection.isHeld).toBe(true);
    expect(harness.frame.parent?.name).toBe('HeldBroodFrame');

    harness.overlay.press('Rimetti il telaino');
    advanceAnimationTime(UPRIGHT_SECONDS + RETURN_SECONDS);

    expect(harness.inspection.isHeld).toBe(false);
    expect(harness.frame.parent).toBe(harness.root);
    expect(harness.frame.position.distanceTo(slot)).toBeLessThan(1e-9);
    expect(harness.frame.quaternion.y).toBeCloseTo(0, 9);
  });

  it('keeps the comb on a hanging frame, picked through one invisible box (R11.b)', () => {
    const harness = createHarness();

    liftFrame(harness);
    advanceAnimationTime(LIFT_SECONDS);
    const comb = harness.frame.getObjectByName('Comb');
    hangHeldFrame(harness);

    expect(harness.frame.getObjectByName('Comb')).toBe(comb);
    const picker = harness.frame.getObjectByName('RackCombPicker');
    expect(picker).toBeInstanceOf(Mesh);
    expect(picker?.visible).toBe(false);
    // The cells answer no rays while the frame hangs, so a tap stays cheap.
    const raycaster = new Raycaster(new Vector3(0, 0, 0), new Vector3(1, 0, 0));
    comb?.traverse((object) => {
      if (object instanceof InstancedMesh) {
        const hits: Intersection[] = [];
        object.raycast(raycaster, hits);
        expect(hits).toHaveLength(0);
      }
    });

    // A tap in the middle of the comb takes the frame back with the same comb.
    if (!picker) {
      throw new Error('The hanging frame has no comb picker.');
    }
    aimAt(harness, picker);
    liftFrame(harness);
    advanceAnimationTime(LIFT_SECONDS);

    expect(harness.inspection.isHeld).toBe(true);
    expect(harness.frame.getObjectByName('Comb')).toBe(comb);
    expect(harness.frame.getObjectByName('RackCombPicker')).toBeUndefined();

    // Back in its box, the frame shows no comb again.
    harness.overlay.press('Rimetti il telaino');
    advanceAnimationTime(UPRIGHT_SECONDS + RETURN_SECONDS);
    expect(harness.frame.getObjectByName('Comb')).toBeUndefined();
  });

  it('draws only the comb face the camera sees, in hand and on the rack (R16)', () => {
    const harness = createHarness();
    liftFrame(harness);
    advanceAnimationTime(LIFT_SECONDS);

    const comb = harness.frame.getObjectByName('Comb');
    const front = comb?.getObjectByName('Comb_front');
    const back = comb?.getObjectByName('Comb_back');

    // The lifted frame is upright, its front face opens toward +X.
    harness.camera.position.set(10, 0, 0);
    harness.inspection.updateView();
    expect(drawnCells(front)).toBeGreaterThan(10 * drawnCells(back));

    harness.camera.position.set(-10, 0, 0);
    harness.inspection.updateView();
    expect(drawnCells(back)).toBeGreaterThan(10 * drawnCells(front));

    // On the rack the camera orbits around it, and the visible face follows.
    hangHeldFrame(harness);
    expect(harness.frame.parent).toBe(harness.rack);
    const place = harness.frame.getWorldPosition(new Vector3());
    const facing = new Vector3(1, 0, 0).transformDirection(harness.frame.matrixWorld);
    harness.camera.position.copy(place).addScaledVector(facing, 5);
    harness.inspection.updateView();
    expect(drawnCells(front)).toBeGreaterThan(10 * drawnCells(back));

    harness.camera.position.copy(place).addScaledVector(facing, -5);
    harness.inspection.updateView();
    expect(drawnCells(back)).toBeGreaterThan(10 * drawnCells(front));

    harness.inspection.dispose();
  });

  it('hangs both a super frame and a brood frame on the rack (R11.c)', () => {
    const harness = createHarness({
      extraFrames: [{ kind: 'super', frameNumber: 5, x: -0.2 }],
    });

    liftFrame(harness);
    advanceAnimationTime(LIFT_SECONDS);
    hangHeldFrame(harness);

    const superFrame = harness.extraFrames[0];
    if (!superFrame) {
      throw new Error('The harness has no super frame.');
    }
    aimAtFrame(harness, superFrame);
    liftFrame(harness);
    advanceAnimationTime(LIFT_SECONDS);
    expect(harness.inspection.isHeld).toBe(true);
    hangHeldFrame(harness);

    expect(harness.frame.parent).toBe(harness.rack);
    expect(superFrame.parent).toBe(harness.rack);
    // Each takes its own slot.
    expect(harness.frame.position.z).not.toBeCloseTo(superFrame.position.z, 6);
  });

  it('keeps put-back available when extraction is only paused by an animation (R12)', () => {
    const harness = createHarness();

    liftFrame(harness);
    advanceAnimationTime(LIFT_SECONDS);
    hangHeldFrame(harness);

    // Extraction is paused (as the live app does while a component animates),
    // but the box state still allows the frame to go back.
    harness.setCanLiftBrood(false);
    aimAtFrame(harness, harness.frame);
    liftFrame(harness);
    advanceAnimationTime(LIFT_SECONDS);

    expect(harness.inspection.isHeld).toBe(true);
    expect(harness.overlay.actions).toContain('Rimetti il telaino');
  });

  it("does not offer put-back while the frame's own box is closed (R8, R12)", () => {
    const harness = createHarness();

    liftFrame(harness);
    advanceAnimationTime(LIFT_SECONDS);
    hangHeldFrame(harness);

    // The box has been closed again while the frame was on the rack.
    harness.setCanPutBack(false);
    aimAtFrame(harness, harness.frame);
    liftFrame(harness);
    advanceAnimationTime(LIFT_SECONDS);

    expect(harness.inspection.isHeld).toBe(true);
    expect(harness.overlay.actions).toContain('Gira');
    expect(harness.overlay.actions).toContain('Appendi al cavalletto');
    expect(harness.overlay.actions).not.toContain('Rimetti il telaino');
  });

  it('does not offer put-back while the frame super is on the ground (R8, R12)', () => {
    const harness = createHarness({ kind: 'super' });

    liftFrame(harness);
    advanceAnimationTime(LIFT_SECONDS);
    hangHeldFrame(harness);

    // The super has been taken off the hive while its frame was on the rack.
    harness.setCanPutBack(false);
    aimAtFrame(harness, harness.frame);
    liftFrame(harness);
    advanceAnimationTime(LIFT_SECONDS);

    expect(harness.inspection.isHeld).toBe(true);
    expect(harness.overlay.actions).not.toContain('Rimetti il telaino');
  });

  /** Puts a big opaque box in `root`, centred on a world point. */
  function addBlocker(root: Group, worldPosition: Vector3): void {
    const blocker = new Mesh(new BoxGeometry(0.6, 0.6, 0.2), new MeshBasicMaterial());
    root.updateWorldMatrix(true, true);
    root.add(blocker);
    blocker.position.copy(root.worldToLocal(worldPosition.clone()));
    root.updateWorldMatrix(true, true);
  }

  it('does not open the hive through a rack object in front of it (R11)', () => {
    const harness = createHarness();
    const topBar = harness.frame.getObjectByName(BROOD_FRAME_NODES.topBar);
    if (!topBar) {
      throw new Error('The frame has no top bar.');
    }
    harness.root.updateWorldMatrix(true, true);
    const world = topBar.getWorldPosition(new Vector3());
    addBlocker(harness.rack, world.clone().add(new Vector3(0, 0, 0.4)));

    aimAt(harness, topBar);
    liftFrame(harness);
    advanceAnimationTime(LIFT_SECONDS);

    expect(harness.inspection.isHeld).toBe(false);
    expect(harness.inspection.isAnimating).toBe(false);
  });

  it('does not pick a rack frame through the hive in front of it (R11)', () => {
    const harness = createHarness();
    liftFrame(harness);
    advanceAnimationTime(LIFT_SECONDS);
    hangHeldFrame(harness);

    const topBar = harness.frame.getObjectByName(BROOD_FRAME_NODES.topBar);
    if (!topBar) {
      throw new Error('The frame has no top bar.');
    }
    harness.rack.updateWorldMatrix(true, true);
    const world = topBar.getWorldPosition(new Vector3());
    addBlocker(harness.root, world.clone().add(new Vector3(0, 0, 0.4)));

    aimAt(harness, topBar);
    liftFrame(harness);
    advanceAnimationTime(LIFT_SECONDS);

    expect(harness.inspection.isHeld).toBe(false);
    expect(harness.inspection.isAnimating).toBe(false);
  });
});

describe('extraction order between boxes', () => {
  it('does not lift a brood frame while the super is still on the hive (R8.b)', () => {
    const harness = createHarness({ kind: 'brood', canLiftBrood: false });

    liftFrame(harness);
    advanceAnimationTime(LIFT_SECONDS);

    expect(harness.inspection.isHeld).toBe(false);
    expect(harness.inspection.isAnimating).toBe(false);
  });
});

describe('boxes with frames out (R13)', () => {
  it('reports no box out when every frame is in its box', () => {
    const harness = createHarness();

    expect(harness.inspection.framesOut.size).toBe(0);
    harness.inspection.dispose();
  });

  it('reports the box of a frame in hand until it is back', () => {
    const harness = createHarness({ kind: 'super' });

    liftFrame(harness);
    advanceAnimationTime(LIFT_SECONDS);
    expect(harness.inspection.framesOut.has('super')).toBe(true);
    expect(harness.inspection.framesOut.has('brood')).toBe(false);

    harness.overlay.press('Rimetti il telaino');
    advanceAnimationTime(HANG_SECONDS);
    expect(harness.inspection.framesOut.size).toBe(0);
    harness.inspection.dispose();
  });

  it('reports the box of a frame hanging on the rack', () => {
    const harness = createHarness();

    liftFrame(harness);
    advanceAnimationTime(LIFT_SECONDS);
    harness.overlay.press('Appendi al cavalletto');
    advanceAnimationTime(HANG_SECONDS);

    expect(harness.inspection.framesOut.has('brood')).toBe(true);
    expect(harness.inspection.framesOut.has('super')).toBe(false);
    harness.inspection.dispose();
  });

  it('still reports a box out until every one of its frames is back', () => {
    const harness = createHarness({
      extraFrames: [{ kind: 'brood', frameNumber: 7, x: -0.15 }],
    });

    const aimAt = (object: Object3D): void => {
      harness.root.updateWorldMatrix(true, true);
      harness.rack.updateWorldMatrix(true, true);
      object.updateWorldMatrix(true, false);
      const world = object.getWorldPosition(new Vector3());
      harness.camera.position.copy(world).add(new Vector3(0, 0.05, 1));
      harness.camera.lookAt(world);
      harness.camera.updateMatrixWorld(true);
    };
    const aimAtFrame = (frame: Group): void => {
      const topBar = frame.getObjectByName(
        frame.userData.frameKind === 'super' ? SUPER_FRAME_NODES.topBar : BROOD_FRAME_NODES.topBar,
      );
      if (!topBar) {
        throw new Error('The frame has no top bar.');
      }
      aimAt(topBar);
    };
    const hang = (): void => {
      harness.overlay.press('Appendi al cavalletto');
      advanceAnimationTime(HANG_SECONDS);
    };

    // The first frame is out and hangs on the rack.
    liftFrame(harness);
    advanceAnimationTime(LIFT_SECONDS);
    hang();
    expect(harness.frame.parent).toBe(harness.rack);

    // The second frame is out and held in the hand.
    const second = harness.extraFrames[0];
    if (!second) {
      throw new Error('The harness has no second frame.');
    }
    aimAtFrame(second);
    liftFrame(harness);
    advanceAnimationTime(LIFT_SECONDS);
    expect(second.parent?.name).toBe('HeldBroodFrame');

    // Both frames are out.
    expect(harness.inspection.framesOut.has('brood')).toBe(true);

    // Returning the held frame leaves the box out: the racked one is still out.
    harness.overlay.press('Rimetti il telaino');
    advanceAnimationTime(HANG_SECONDS);
    expect(second.parent).toBe(harness.root);
    expect(harness.inspection.framesOut.has('brood')).toBe(true);

    // Taking the racked frame back and returning it clears the box.
    aimAtFrame(harness.frame);
    liftFrame(harness);
    advanceAnimationTime(LIFT_SECONDS);
    expect(harness.frame.parent?.name).toBe('HeldBroodFrame');
    harness.overlay.press('Rimetti il telaino');
    advanceAnimationTime(HANG_SECONDS);
    expect(harness.frame.parent).toBe(harness.root);
    expect(harness.inspection.framesOut.size).toBe(0);
  });
});

describe('comb on the held frame at the Minimum tier (R6.a)', () => {
  it('keeps the cell walls at full 3D depth on the WebGL 2 fallback', () => {
    const harness = createHarness({ frameNumber: 4, tier: 'minimum' });
    liftFrame(harness);
    advanceAnimationTime(LIFT_SECONDS);

    const comb = harness.frame.getObjectByName('Comb');
    const empty = comb?.getObjectByName('Comb_empty_front') as InstancedMesh | undefined;
    const egg = comb?.getObjectByName('Comb_egg_front') as InstancedMesh | undefined;
    expect(empty).toBeDefined();
    expect(egg).toBeDefined();

    const positions = empty?.geometry.getAttribute('position');
    let minX = Number.POSITIVE_INFINITY;
    let maxX = Number.NEGATIVE_INFINITY;
    if (positions) {
      for (let index = 0; index < positions.count; index += 1) {
        minX = Math.min(minX, positions.getX(index));
        maxX = Math.max(maxX, positions.getX(index));
      }
    }
    // The six wax walls still span the whole cell depth, not a flat disc.
    expect(maxX - minX).toBeCloseTo(millimetresToMetres(dimensions.comb.cellDepth), 9);

    const eggPositions = egg?.geometry.getAttribute('position');
    let eggMaxX = Number.NEGATIVE_INFINITY;
    let eggMaxZ = Number.NEGATIVE_INFINITY;
    let eggMinZ = Number.POSITIVE_INFINITY;
    if (eggPositions) {
      for (let index = 0; index < eggPositions.count; index += 1) {
        eggMaxX = Math.max(eggMaxX, eggPositions.getX(index));
        eggMaxZ = Math.max(eggMaxZ, eggPositions.getZ(index));
        eggMinZ = Math.min(eggMinZ, eggPositions.getZ(index));
      }
    }
    expect(eggMaxX).toBeGreaterThan(0);
    expect(eggMaxZ - eggMinZ).toBeGreaterThan(0);

    harness.inspection.dispose();
  });
});

describe('rendering with live bees on the held frame (R6.b, ADR 0011)', () => {
  it('keeps drawing while the held frame carries live bees', () => {
    const harness = createHarness();
    liftFrame(harness);
    advanceAnimationTime(LIFT_SECONDS);

    expect(harness.inspection.isHeld).toBe(true);
    expect(harness.inspection.isAnimating).toBe(false);
    expect(harness.inspection.beesInView()).toBe(true);

    const scheduler = createRenderScheduler();
    const idle = {
      input: false,
      damping: false,
      animating: harness.inspection.isAnimating,
      liveBees: harness.inspection.beesInView(),
    };
    // The lift's final pose and any settling frames are drawn once.
    expect(scheduler.shouldRender(idle)).toBe(true);
    // The bees never stop moving, so the scene keeps drawing every frame.
    expect(scheduler.shouldRender(idle)).toBe(true);
    expect(scheduler.shouldRender(idle)).toBe(true);
    // With no bees in view and nothing moving, the scene comes to rest.
    expect(scheduler.shouldRender({ ...idle, liveBees: false })).toBe(false);

    harness.inspection.dispose();
  });

  it('draws workers and drones with instancing on both comb faces (ADR 0005)', () => {
    const harness = createHarness();
    liftFrame(harness);
    advanceAnimationTime(LIFT_SECONDS);

    for (const face of ['front', 'back']) {
      const combFace = harness.frame.getObjectByName(`Comb_${face}`);
      const swarm = combFace?.getObjectByName(`Bees_${face}`);
      expect(swarm, `the ${face} comb face carries its bees`).toBeDefined();
      const meshes: InstancedMesh[] = [];
      swarm?.traverse((object) => {
        if (object instanceof InstancedMesh) {
          meshes.push(object);
        }
      });
      // One InstancedMesh per part of each kind of bee, never one mesh per bee.
      expect(meshes).toHaveLength(4);
      const counts = meshes.map((mesh) => mesh.count);
      const [workers = 0, , drones = 0] = counts;
      expect(counts).toEqual([workers, workers, drones, drones]);
      expect(workers + drones).toBe(1000);
      expect(drones).toBeGreaterThan(0);
    }

    harness.inspection.dispose();
  });
});

describe('the queen in the hand (R8, R9)', () => {
  const home = queenHome();
  const court = createQueenCourt(home);

  function queenMeshes(harness: Harness): InstancedMesh[] {
    const found: InstancedMesh[] = [];
    harness.frame.traverse((object) => {
      if (object instanceof InstancedMesh && /_(queen|court)_/.test(object.name))
        found.push(object);
    });
    return found;
  }

  /** Where the queen is drawn on her comb face, in millimetres. */
  function drawnQueen(harness: Harness): { x: number; y: number } {
    const matrix = new Matrix4();
    queenMeshes(harness).at(-1)?.getMatrixAt(0, matrix);
    const { y, z } = new Vector3().setFromMatrixPosition(matrix);
    return { x: z / millimetresToMetres(1), y: y / millimetresToMetres(1) };
  }

  it('walks with her court on her own frame, before and after the rack', () => {
    const harness = createHarness({ frameNumber: home.frameNumber });
    liftFrame(harness);
    advanceAnimationTime(LIFT_SECONDS);

    const meshes = queenMeshes(harness);
    const workers = court.members.length;
    expect(meshes.map((mesh) => mesh.count)).toEqual([workers, workers, 1, 1]);
    for (const mesh of meshes) expect(mesh.parent?.name).toBe(`Bees_${home.face}`);
    const counts = (harness.frame.getObjectByName(`Bees_${home.face}`)?.children ?? []).map(
      (mesh) => (mesh as InstancedMesh).count,
    );
    // Two parts for each bee, all of them within the thousand of the face.
    expect(counts.reduce((total, count) => total + count, 0) / 2).toBe(1000);

    const follows = (seconds: number): void => {
      harness.setBeeSeconds(seconds);
      harness.inspection.updateView();
      expect(drawnQueen(harness).x).toBeCloseTo(court.queenAt(seconds).x, 3);
      expect(drawnQueen(harness).y).toBeCloseTo(court.queenAt(seconds).y, 3);
    };
    follows(0);
    follows(12);

    expect(harness.inspection.hangFrame()).toBe(true);
    advanceAnimationTime(5);
    expect(harness.inspection.isHeld).toBe(false);
    expect(harness.inspection.liftNextFrame()).toBe(true);
    advanceAnimationTime(LIFT_SECONDS);
    expect(queenMeshes(harness)).toEqual(meshes);
    follows(20);

    let disposed = 0;
    meshes.forEach((mesh) => mesh.addEventListener('dispose', () => (disposed += 1)));
    harness.inspection.dispose();
    expect(disposed).toBe(4);
  });

  it('is on no other frame', () => {
    const harness = createHarness({ frameNumber: home.frameNumber === 4 ? 5 : 4 });
    liftFrame(harness);
    advanceAnimationTime(LIFT_SECONDS);
    expect(queenMeshes(harness)).toHaveLength(0);
    harness.inspection.dispose();
  });

  it('keeps the draws before the rise, also when her face is prepared first', () => {
    const draws = (frameNumber: number, face: 'front' | 'back'): number => {
      const harness = createHarness({ tier: 'medium', frameNumber });
      if (face === 'back') {
        harness.camera.position.x = -2;
        harness.camera.updateMatrixWorld(true);
      }
      expect(harness.inspection.liftNextFrame()).toBe(true);
      let count = 0;
      for (; harness.inspection.isPreparing; count += 1) {
        expect(count).toBeLessThan(35);
        harness.inspection.updateView();
      }
      harness.inspection.dispose();
      return count;
    };
    expect(draws(home.frameNumber, 'front')).toBe(10);
    expect(draws(home.frameNumber, 'back')).toBe(26);
  });
});

describe('comb preparation before a lift (R16)', () => {
  function faceMeshes(face: Group): InstancedMesh[] {
    return face.children.filter((child): child is InstancedMesh => child instanceof InstancedMesh);
  }

  for (const [kind, frameNumber] of [
    ['brood', 4],
    ['brood', 1],
    ['super', 5],
  ] as const) {
    it(`keeps the ${kind} ${frameNumber} frame still until the visible face is complete and uploads the hidden face during the lift`, () => {
      const harness = createHarness({ tier: 'medium', kind, frameNumber });
      liftFrame(harness);
      expect(harness.inspection.isPreparing).toBe(true);
      const pivot = harness.frame.parent as Group;
      const startY = pivot.position.y;
      const comb = harness.frame.getObjectByName('Comb') as Group;
      const front = comb.getObjectByName('Comb_front') as Group;
      const back = comb.getObjectByName('Comb_back') as Group;
      let preparationDraws = 0;
      while (harness.inspection.isPreparing) {
        advanceClock(1 / 30);
        harness.inspection.updateView();
        expect(pivot.position.y).toBe(startY);
        expect(comb.position.y).toBe(COMB_OFFSCREEN_Y);
        for (const mesh of faceMeshes(front)) expect(mesh.count).toBe(mesh.userData.cellCount);
        for (const mesh of faceMeshes(front)) expect(mesh.frustumCulled).toBe(false);
        expect(back.children).toHaveLength(0);
        expect(harness.overlay.actions).not.toContain('Gira');
        expect(harness.inspection.turnFrame()).toBe(false);
        preparationDraws += 1;
        expect(preparationDraws).toBeLessThanOrEqual(12);
      }
      expect(preparationDraws).toBe(
        kind === 'brood' && frameNumber === 4 ? 10 : kind === 'brood' ? 6 : 5,
      );
      expect(front.getObjectByName('Bees_front')).toBeDefined();
      const cells =
        kind === 'brood' ? broodComb(frameNumber, 'front') : superComb(frameNumber, 'front');
      expect(faceMeshes(front).reduce((total, mesh) => total + mesh.count, 0)).toBe(
        cells.cells.length,
      );
      const frontCount = front.children.length;
      harness.inspection.updateView();
      expect(comb.position.y).toBeGreaterThan(0);
      expect(front.children.length).toBe(frontCount);
      expect(back.position.y).toBe(COMB_OFFSCREEN_Y);
      expect(harness.overlay.actions).not.toContain('Gira');
      let hiddenDraws = 0;
      let sawHiddenUpload = false;
      while (back.position.y === COMB_OFFSCREEN_Y) {
        advanceClock(1 / 30);
        harness.inspection.updateView();
        if (back.position.y === COMB_OFFSCREEN_Y) {
          for (const mesh of [...faceMeshes(front), ...faceMeshes(back)]) {
            // Every cell is drawn once before its face can be shown.
            expect(mesh.visible).toBe(true);
            expect(mesh.count).toBe(mesh.userData.cellCount);
          }
          for (const mesh of faceMeshes(back)) {
            expect(mesh.frustumCulled).toBe(false);
            sawHiddenUpload = true;
          }
        }
        hiddenDraws += 1;
        expect(hiddenDraws).toBeLessThan(30);
      }
      expect(sawHiddenUpload).toBe(true);
      expect(back.position.y).toBe(0);
      expect(back.getObjectByName('Bees_back')).toBeDefined();
      const drawn = [drawnCells(front), drawnCells(back)].sort((a, b) => a - b);
      expect(drawn[1]).toBeGreaterThan(8 * (drawn[0] ?? 0));
      const otherCells =
        kind === 'brood' ? broodComb(frameNumber, 'back') : superComb(frameNumber, 'back');
      expect(faceMeshes(back).reduce((total, mesh) => total + mesh.userData.cellCount, 0)).toBe(
        otherCells.cells.length,
      );
      for (let frame = hiddenDraws; frame < 25; frame += 1) {
        advanceClock(LIFT_SECONDS / 24);
        harness.inspection.updateView();
        expect(comb.position.y).toBeGreaterThan(0);
      }
      expect(harness.inspection.isAnimating).toBe(false);
      expect(harness.overlay.actions).toContain('Gira');
      harness.inspection.dispose();
    });
  }

  it('frees the partially built comb when inspection is interrupted', () => {
    const harness = createHarness();
    expect(harness.inspection.liftNextFrame()).toBe(true);
    for (let step = 0; step < 4; step += 1) harness.inspection.updateView();
    const mesh = harness.frame.getObjectByName('Comb_empty_front') as InstancedMesh;
    expect(mesh).toBeInstanceOf(InstancedMesh);
    let instanceDisposed = false;
    let geometryDisposed = false;
    mesh.addEventListener('dispose', () => (instanceDisposed = true));
    mesh.geometry.addEventListener('dispose', () => (geometryDisposed = true));
    harness.inspection.dispose();
    expect(instanceDisposed).toBe(true);
    expect(geometryDisposed).toBe(true);
    expect(harness.frame.getObjectByName('Comb')).toBeUndefined();
  });

  it('chooses drones, places bees, selects routes and builds buffers in different draws', () => {
    const harness = createHarness({ frameNumber: 4 });
    expect(harness.inspection.liftNextFrame()).toBe(true);
    const comb = harness.frame.getObjectByName('Comb') as Group;
    expect(comb.getObjectByName('Bees_front')).toBeUndefined();
    for (let draw = 1; draw <= 6; draw += 1) {
      harness.inspection.updateView();
      expect(comb.getObjectByName('Bees_front')).toBeUndefined();
      expect(comb.position.y).toBe(COMB_OFFSCREEN_Y);
    }
    harness.inspection.updateView(); // Only now are the instance buffers built.
    expect(comb.getObjectByName('Bees_front')).toBeDefined();
    expect(comb.position.y).toBe(COMB_OFFSCREEN_Y);
    while (harness.inspection.isPreparing) harness.inspection.updateView();
    for (let draw = 1; draw <= 4; draw += 1) {
      harness.inspection.updateView();
      expect(comb.getObjectByName('Bees_back')).toBeUndefined();
      expect(harness.inspection.turnFrame()).toBe(false);
    }
    harness.inspection.updateView(); // The second face builds its buffers separately too.
    expect(comb.getObjectByName('Bees_back')).toBeDefined();
    expect((comb.getObjectByName('Comb_back') as Group).position.y).toBe(COMB_OFFSCREEN_Y);

    // Revealing the comb turns culling back on for its cells, not for the bees,
    // which the shader moves out of the bounds the renderer knows.
    for (let draw = 1; draw <= 30; draw += 1) harness.inspection.updateView();
    for (const face of ['front', 'back']) {
      const bees = comb.getObjectByName(`Bees_${face}`) as Group;
      expect(bees.children.some((mesh) => mesh.frustumCulled)).toBe(false);
    }
    expect(comb.getObjectByName('Comb_empty_front')?.frustumCulled).toBe(true);
    harness.inspection.dispose();
  });

  it('releases the first swarm and an unfinished second face on interruption', () => {
    const harness = createHarness({ frameNumber: 4 });
    expect(harness.inspection.liftNextFrame()).toBe(true);
    for (let step = 0; harness.inspection.isPreparing; step += 1) {
      expect(step).toBeLessThan(12);
      harness.inspection.updateView();
    }
    harness.inspection.updateView(); // Starts the second face's placement.
    const swarm = harness.frame.getObjectByName('Bees_front') as Group;
    const meshes = swarm.children as InstancedMesh[];
    let disposed = 0;
    meshes.forEach((mesh) =>
      mesh.addEventListener('dispose', () => {
        disposed += 1;
      }),
    );
    expect(harness.frame.getObjectByName('Bees_back')).toBeUndefined();
    harness.inspection.dispose();
    // Body and sheer parts of the workers and of the drones.
    expect(disposed).toBe(4);
    expect(harness.frame.getObjectByName('Comb')).toBeUndefined();
  });

  it('prepares the back first when the camera starts behind the frame', () => {
    const harness = createHarness();
    harness.camera.position.x = -2;
    harness.camera.updateMatrixWorld(true);
    expect(harness.inspection.liftNextFrame()).toBe(true);
    harness.inspection.updateView();
    const comb = harness.frame.getObjectByName('Comb') as Group;
    const back = comb.getObjectByName('Comb_back') as Group;
    const front = comb.getObjectByName('Comb_front') as Group;
    for (let step = 0; back.children.length === 0; step += 1) {
      expect(step).toBeLessThan(12);
      harness.inspection.updateView();
    }
    expect(back.children.length).toBeGreaterThan(0);
    expect(front.children.length).toBe(0);
    const startY = (harness.frame.parent as Group).position.y;
    for (let step = 0; harness.inspection.isPreparing; step += 1) {
      expect(step).toBeLessThan(35);
      advanceClock(0.5); // At 2 FPS the camera must not cross an absent face.
      harness.inspection.updateView();
      expect((harness.frame.parent as Group).position.y).toBe(startY);
      expect(comb.position.y).toBe(COMB_OFFSCREEN_Y);
    }
    harness.inspection.updateView();
    expect(front.position.y).toBe(0);
    expect(back.children.length).toBeGreaterThan(0);
    expect(front.children.length).toBeGreaterThan(0);
    harness.inspection.dispose();
  });

  it('does not offer turn or rack if the rise finishes before the other face is uploaded', () => {
    const harness = createHarness();
    expect(harness.inspection.liftNextFrame()).toBe(true);
    for (let step = 0; harness.inspection.isPreparing; step += 1) {
      expect(step).toBeLessThan(12);
      harness.inspection.updateView();
    }
    harness.inspection.updateView(); // starts rise; other face is not yet prepared
    advanceClock(LIFT_SECONDS + 0.1);
    expect(harness.inspection.isAnimating).toBe(true);
    expect(harness.overlay.actions).not.toContain('Gira');
    expect(harness.inspection.turnFrame()).toBe(false);
    for (let step = 0; harness.inspection.isAnimating; step += 1) {
      expect(step).toBeLessThan(30);
      harness.inspection.updateView();
      if (harness.inspection.isAnimating) expect(harness.overlay.actions).not.toContain('Gira');
    }
    expect(harness.inspection.isAnimating).toBe(false);
    expect(harness.overlay.actions).toContain('Gira');
    harness.inspection.dispose();
  });

  it('finishes both faces before turning or racking', () => {
    const harness = createHarness({ tier: 'minimum' });
    expect(harness.inspection.liftNextFrame()).toBe(true);
    expect(harness.frame.getObjectByName('Comb_empty_front')).toBeUndefined();
    advanceAnimationTime(LIFT_SECONDS);
    expect(harness.inspection.isAnimating).toBe(false);
    expect(harness.frame.getObjectByName('Comb_empty_back')).toBeInstanceOf(InstancedMesh);
    expect(harness.inspection.turnFrame()).toBe(true);
    advanceAnimationTime(TURN_SECONDS);
    expect(harness.inspection.hangFrame()).toBe(true);
    advanceAnimationTime(HANG_SECONDS);
    expect(harness.frame.getObjectByName('Comb_empty_back')).toBeInstanceOf(InstancedMesh);
    harness.inspection.dispose();
  });

  it('uses the new tier when a frame is lifted again after a tier change', () => {
    const harness = createHarness({ tier: 'minimum' });
    expect(harness.inspection.liftNextFrame()).toBe(true);
    advanceAnimationTime(LIFT_SECONDS);
    const minimum = harness.frame.getObjectByName('Comb_matureLarva_front') as InstancedMesh;
    const minimumVertices = minimum.geometry.getAttribute('position').count;
    expect(harness.inspection.putBackFrame()).toBe(true);
    advanceAnimationTime(UPRIGHT_SECONDS + RETURN_SECONDS);
    harness.setTier('high');
    expect(harness.inspection.liftNextFrame()).toBe(true);
    advanceAnimationTime(LIFT_SECONDS);
    const high = harness.frame.getObjectByName('Comb_matureLarva_front') as InstancedMesh;
    expect(high.geometry.getAttribute('position').count).toBeGreaterThan(minimumVertices);
    harness.inspection.dispose();
  });
});

describe('scripted benchmark frame steps (R16)', () => {
  it('lifts a frame, turns it, racks it and puts it back through the benchmark actions', () => {
    const harness = createHarness({ frameNumber: 4 });

    expect(harness.inspection.liftNextFrame()).toBe(true);
    advanceAnimationTime(LIFT_SECONDS);
    expect(harness.inspection.isHeld).toBe(true);

    expect(harness.inspection.turnFrame()).toBe(true);
    advanceAnimationTime(TURN_SECONDS);
    expect(harness.inspection.isAnimating).toBe(false);

    expect(harness.inspection.hangFrame()).toBe(true);
    advanceAnimationTime(HANG_SECONDS);
    expect(harness.frame.parent).toBe(harness.rack);

    // The benchmark takes the racked frame back into the hand to put it back.
    expect(harness.inspection.liftNextFrame()).toBe(true);
    advanceAnimationTime(LIFT_SECONDS);
    expect(harness.inspection.isHeld).toBe(true);

    expect(harness.inspection.putBackFrame()).toBe(true);
    advanceAnimationTime(UPRIGHT_SECONDS + RETURN_SECONDS);
    expect(harness.frame.parent).toBe(harness.root);
    expect(harness.inspection.isHeld).toBe(false);

    harness.inspection.dispose();
  });
});

describe('frame shadows when a held frame goes back (R6)', () => {
  it('reapplies the tier setting after a change while the frame was out', () => {
    const harness = createHarness();
    const topBar = harness.frame.getObjectByName(BROOD_FRAME_NODES.topBar);
    expect(topBar).toBeInstanceOf(Mesh);
    if (!(topBar instanceof Mesh)) {
      return;
    }
    topBar.castShadow = true;

    expect(harness.inspection.liftNextFrame()).toBe(true);
    advanceAnimationTime(LIFT_SECONDS);
    harness.setTier('low');
    expect(harness.inspection.putBackFrame()).toBe(true);
    advanceAnimationTime(UPRIGHT_SECONDS + RETURN_SECONDS);
    expect(topBar.castShadow).toBe(false);

    harness.setTier('high');
    expect(harness.inspection.liftNextFrame()).toBe(true);
    advanceAnimationTime(LIFT_SECONDS);
    expect(harness.inspection.putBackFrame()).toBe(true);
    advanceAnimationTime(UPRIGHT_SECONDS + RETURN_SECONDS);
    expect(topBar.castShadow).toBe(true);

    harness.inspection.dispose();
  });
});
