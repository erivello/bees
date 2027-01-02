import { gsap } from 'gsap';
import {
  BoxGeometry,
  Group,
  InstancedMesh,
  MathUtils,
  Mesh,
  Quaternion,
  Vector2,
  Vector3,
  type Intersection,
  type Object3D,
  type PerspectiveCamera,
} from 'three';
import type { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { t } from '../../core/i18n';
import { ScenePicker, canvasCoordinates, isPartOf, skipRaycast } from '../../core/pick';
import { dimensions, millimetresToMetres } from '../../domain/dimensions';
import {
  isCellContent,
  springFrameRole,
  type CellContent,
  type FrameFace,
  type FrameKind,
} from '../../domain/comb';
import { prepareFaceBees, type FaceBeePreparation } from '../../domain/bees';
import { cellInfoKeys } from '../../domain/cell-info';
import {
  cameraScale,
  clampZoom,
  moveCloseUp,
  type CloseUpView,
  type FrameExtent,
  type FramePoint,
} from '../../domain/close-up-view';
import { frameRackSlotPosition, nextFreeFrameRackSlot } from '../../domain/frame-rack';
import {
  BROOD_FRAME_NODES,
  HELD_BROOD_FRAME_NODE,
  HELD_SUPER_FRAME_NODE,
  SUPER_FRAME_NODES,
} from '../../domain/model-contract';
import { qualitySettings, type QualityTier } from '../../domain/quality';
import { setFrameShadowCasting } from '../hive/frame-shadows';
import { createBeeSwarm, disposeBeeSwarm, poseCourt, type BeeModels } from '../bees/bees';
import { COMB_OFFSCREEN_Y, createIncrementalComb, type CombMesh } from '../comb/comb';
import type { LoadedHive } from '../hive/hive';
import type { Overlay } from '../ui/overlay';
import { frameLabel } from './frame-label';

const LIFT_DURATION_SECONDS = 0.8;
/** Time spent turning a held frame upright before it starts to descend. */
const UPRIGHT_DURATION_SECONDS = 0.3;
const RETURN_DURATION_SECONDS = 0.7;
/** Time spent turning a held frame over to show its other face. */
const TURN_DURATION_SECONDS = 0.6;
/** How fast a wheel notch moves the close-up camera, per pixel of scroll. */
const WHEEL_ZOOM_RATE = 0.0015;
const TAP_TOLERANCE_PIXELS = 8;
/** `PointerEvent.button` of the right mouse button. */
const RIGHT_BUTTON = 2;
const DRAG_RADIANS_PER_PIXEL = 0.008;
/** How far the close-up camera rises above the held frame, per metre of distance. */
const CAMERA_RISE_RATIO = 0.08;
/** How far the close-up camera stands in front of the held frame, per metre. */
const CAMERA_FORWARD_RATIO = 0.12;
const WORLD_UP = new Vector3(0, 1, 0);
/** A frame on the rack is turned a quarter turn, so it hangs across the rails. */
const RACK_ROTATION_Y = Math.PI / 2;

/** Name of the invisible box that stands in for a hanging comb when picking. */
const RACK_COMB_PICKER_NAME = 'RackCombPicker';

/**
 * Whether an object and all its ancestors are visible. The picker's raycaster
 * ignores `visible`, so a hidden object can still answer a ray: the held comb
 * hides the face away from the camera, and a tap through a gap must not identify
 * a cell on that hidden face (R16).
 */
function isVisibleInTree(object: Object3D): boolean {
  let current: Object3D | null = object;
  while (current) {
    if (!current.visible) {
      return false;
    }
    current = current.parent;
  }
  return true;
}

/**
 * The content of the comb instance a ray hit, read through its instance ID and
 * the mesh's bucket, so identification never guesses from position (ADR 0005).
 */
function cellContentFromHit(hit: Intersection): CellContent | null {
  if (!(hit.object instanceof InstancedMesh) || hit.instanceId === undefined) {
    return null;
  }
  const content = hit.object.userData.cellContent;
  return isCellContent(content) ? content : null;
}

/**
 * Makes a hanging frame's comb cheap to pick: its thousands of instanced cells
 * stop answering rays, and one invisible box the size of the comb answers for
 * them, so a tap on the comb still takes the frame back (R11.b).
 */
function addRackCombPicker(comb: CombMesh, kind: FrameKind): void {
  const box = kind === 'super' ? dimensions.superBox : dimensions.broodBox;
  const frameDims = kind === 'super' ? dimensions.superFrame : dimensions.broodFrame;
  comb.group.traverse((object) => {
    if (object instanceof Mesh) {
      object.raycast = skipRaycast;
    }
  });
  const picker = new Mesh(
    new BoxGeometry(
      millimetresToMetres(frameDims.sideBarDepth),
      millimetresToMetres(
        box.frameHeight - frameDims.topBarThickness - frameDims.bottomBarThickness,
      ),
      millimetresToMetres(box.frameWidth - 2 * frameDims.sideBarThickness),
    ),
  );
  picker.name = RACK_COMB_PICKER_NAME;
  picker.visible = false;
  comb.group.add(picker);
}

/** Gives the comb cells their rays back when the frame is in hand again. */
function removeRackCombPicker(comb: CombMesh): void {
  const picker = comb.group.getObjectByName(RACK_COMB_PICKER_NAME);
  if (picker instanceof Mesh) {
    picker.removeFromParent();
    picker.geometry.dispose();
  }
  comb.group.traverse((object) => {
    // Only the comb's cell instances had their raycast replaced; the bees keep
    // their own no-op raycast, so tapping the comb still identifies cells.
    if (object instanceof Mesh && object.userData.cellContent !== undefined) {
      Reflect.deleteProperty(object, 'raycast');
    }
  });
}

/** The top-bar node whose tap lifts a frame of each kind. */
const FRAME_TOP_BARS: Record<FrameKind, string> = {
  brood: BROOD_FRAME_NODES.topBar,
  super: SUPER_FRAME_NODES.topBar,
};

export interface FrameInspectionOptions {
  readonly hive: LoadedHive;
  /** The rack the inspected frames hang on, on the right of the hive (R11). */
  readonly rack: Group;
  readonly camera: PerspectiveCamera;
  readonly controls: OrbitControls;
  readonly domElement: HTMLElement;
  readonly overlay: Overlay;
  /**
   * Whether a brood frame can be pulled out of its box right now: the brood box
   * must be fully open and no component moving.
   */
  canLiftBrood(): boolean;
  /**
   * Whether a super frame can be pulled out of its box right now: the inner
   * cover must be off, the super on the hive and no component moving.
   */
  canLiftSuper(): boolean;
  /**
   * Whether a frame of this kind may go back into its own box right now, which
   * needs the box on the hive and opened as extraction requires (R8, R12). This
   * is the pure box state, without the component animation flag.
   */
  canPutBack(kind: FrameKind): boolean;
  /** Asks for a frame after a drag the render loop cannot see. */
  requestRender(): void;
  /** The active quality tier, which sets the comb's content detail (R6). */
  getQualityTier: () => QualityTier;
  /** The bee models the held frame's swarm instances (ADR 0005). */
  readonly beeModels: BeeModels;
}

export interface FrameInspection {
  /** Whether a frame is being lifted, turned over or put back right now. */
  readonly isAnimating: boolean;
  /** Whether a stationary frame is preparing its comb before the rise. */
  readonly isPreparing: boolean;
  /** Whether a frame is out of the box in the close-up view. */
  readonly isHeld: boolean;
  /**
   * The world-space point of the frame in hand the close-up looks at, for the
   * depth of field, or null when no frame is held (SPEC §12.1).
   */
  readonly focusPoint: Vector3 | null;
  /**
   * The boxes with at least one frame out of place, in hand or on the rack. A
   * component of such a box cannot be put back until its frames are in place
   * (PRD #50, R13).
   */
  readonly framesOut: ReadonlySet<FrameKind>;
  /**
   * Lifts the next frame the scripted benchmark can reach: a frame hanging on
   * the rack first, otherwise a brood frame of an open box (the benchmark opens
   * every component before it extracts). Returns false while a frame is held,
   * moving or nothing can be lifted.
   */
  liftNextFrame(): boolean;
  /**
   * Builds and submits the held comb before the rise, then shows only the face
   * that opens toward the camera (R16), for the frame in hand and for those on
   * the rack. Called each frame before the draw; does nothing when no frame is
   * out of the hive.
   */
  updateView(): void;
  /**
   * Whether live bees are in view: only the held frame carries them in this
   * slice. Drives continuous rendering (ADR 0011, R6.b).
   */
  beesInView(): boolean;
  /** Turns the held frame over, as the "Gira" button does. */
  turnFrame(): boolean;
  /** Hangs the held frame on the rack. */
  hangFrame(): boolean;
  /** Puts the held frame back in its own slot. */
  putBackFrame(): boolean;
  /** Removes the pointer listeners and restores a held frame. */
  dispose(): void;
}

/** The box slot a frame came from, so it can always go back to its own place. */
interface FrameHome {
  readonly parent: Object3D;
  readonly position: Vector3;
  readonly quaternion: Quaternion;
}

interface HeldFrame {
  readonly frame: Object3D;
  readonly kind: FrameKind;
  readonly home: FrameHome;
  /** Half the frame height, used to turn a base position into the frame centre. */
  readonly halfFrame: number;
  readonly pivot: Group;
  readonly comb: CombMesh;
  /** The swarms of the faces prepared so far, one per comb face. */
  readonly bees: Group[];
  firstBeePrep: FaceBeePreparation | null;
  otherBeePrep: FaceBeePreparation | null;
  /** Skip the two comb generation/geometry draws before preparing bee data. */
  firstCombSteps: number;
  otherCombReady: boolean;
  readonly savedCameraPosition: Vector3;
  readonly savedTarget: Vector3;
  /** Vector from the frame to the close-up camera at the default zoom. */
  readonly cameraOffset: Vector3;
  /** The point of the frame in the middle of the view, and the zoom. */
  view: CloseUpView;
  /** The camera-facing face is built; its offscreen draw runs on this tick. */
  firstFaceBuilt: boolean;
  /** Both faces have had a complete draw; turn and rack can be offered. */
  bothFacesSubmitted: boolean;
  /** The other face is built but needs its final offscreen draw. */
  otherFaceBuilt: boolean;
  /** A camera behind the frame must not cross to an unprepared face mid-rise. */
  waitForOtherFace: boolean;
  /** The comb face the camera saw when the lift began. */
  readonly firstFace: FrameFace;
  liftFinished: boolean;
  finishLift: () => void;
}

/** A two-finger gesture in progress. */
interface Pinch {
  readonly startSpan: number;
  readonly startZoom: number;
  /** The point between the fingers at the last move. */
  middle: Vector2;
}

interface PickedFrame {
  readonly frame: Object3D;
  readonly kind: FrameKind;
  readonly number: number;
}

/** The nearest ancestor that is one of the assembled frames, if any. */
function frameFrom(object: Object3D): Object3D | null {
  let current: Object3D | null = object;
  while (current) {
    if (typeof current.userData.frameNumber === 'number') {
      return current;
    }
    current = current.parent;
  }
  return null;
}

function isTopBarHit(object: Object3D, frame: Object3D, kind: FrameKind): boolean {
  const topBar = FRAME_TOP_BARS[kind];
  let current: Object3D | null = object;
  while (current && current !== frame) {
    if (current.name === topBar) {
      return true;
    }
    current = current.parent;
  }
  return false;
}

/**
 * Lifts a brood or super frame out of its box and holds it in a close-up view:
 * the top bar is tapped, the frame rises clear of the rim with a GSAP tween, the
 * camera follows, dragging turns the frame freely, wheel or pinch zooms, two
 * fingers or the right button move the view across the frame,
 * "Gira" turns it over about the vertical axis, "Appendi al cavalletto" hangs it
 * on the rack and a button puts it back in its own slot. A frame already on the
 * rack is taken back into the hand by touching it. Brood frames need the super
 * and queen excluder off; super frames need the inner cover off with the super
 * still in place (PRD #50, R8), and both wait while another hive animation is
 * running. Putting a frame back needs its own box on the hive and open the same
 * way (R12).
 */
export function createFrameInspection(options: FrameInspectionOptions): FrameInspection {
  const { hive, rack, camera, controls, domElement, overlay } = options;
  const picker = new ScenePicker();
  const pickRoots = [hive.root, rack];
  const rotation = new Quaternion();
  const rackQuaternion = new Quaternion().setFromAxisAngle(WORLD_UP, RACK_ROTATION_Y);
  const cameraForward = new Vector3();
  const cameraRight = new Vector3();

  // Every frame's own box slot, captured before anything moves, so a frame can
  // always go back to where it came from (R12.a).
  const homes = new Map<Object3D, FrameHome>();
  hive.root.traverse((object) => {
    if (typeof object.userData.frameNumber !== 'number') {
      return;
    }
    if (!object.parent) {
      return;
    }
    homes.set(object, {
      parent: object.parent,
      position: object.position.clone(),
      quaternion: object.quaternion.clone(),
    });
  });
  // Which rack slot each hanging frame takes.
  const racked = new Map<Object3D, number>();
  // The comb each hanging frame keeps on show (R11).
  const rackCombs = new Map<Object3D, CombMesh>();
  /** The hidden swarms of the racked frames, ready to show again in the hand. */
  const rackBees = new Map<Object3D, Group[]>();

  const frameLiftHeight = millimetresToMetres(dimensions.inspection.frameLiftHeight);
  const closeUpDistance = millimetresToMetres(dimensions.inspection.closeUpDistance);

  let held: HeldFrame | null = null;
  let motion: gsap.core.Timeline | null = null;
  let pressPointerId: number | null = null;
  let pressX = 0;
  let pressY = 0;
  let rotating = false;
  let lastX = 0;
  let lastY = 0;
  const activePointers = new Map<number, Vector2>();
  let pinch: Pinch | null = null;
  /** The pointer moving the view with the right button, and where it was last. */
  let panPointerId: number | null = null;
  const panPoint = new Vector2();
  /** Whether the identification card is on screen, to avoid hiding it twice. */
  let cellCardVisible = false;

  function canLift(kind: FrameKind): boolean {
    return kind === 'super' ? options.canLiftSuper() : options.canLiftBrood();
  }

  function canPutBack(kind: FrameKind): boolean {
    return options.canPutBack(kind);
  }

  /** Shows the identification card and asks for the frame the overlay change needs. */
  function showCellCard(name: string, explanation: string): void {
    overlay.showCellCard(name, explanation);
    cellCardVisible = true;
    options.requestRender();
  }

  /** Hides the identification card only when it is showing, asking for one frame. */
  function hideCellCard(): void {
    if (!cellCardVisible) {
      return;
    }
    cellCardVisible = false;
    overlay.hideCellCard();
    options.requestRender();
  }

  /**
   * Identifies the cell of the held frame under the pointer (R15). The pick goes
   * through both roots, so an object in front of the held comb still hides it;
   * the content comes from the instance ID, never from the renderer geometry.
   */
  function identifyCell(event: PointerEvent): void {
    if (held === null) {
      return;
    }
    const nearest = picker.nearest(event, camera, domElement, pickRoots);
    if (
      !nearest ||
      !isPartOf(nearest.object, held.comb.group) ||
      !isVisibleInTree(nearest.object)
    ) {
      hideCellCard();
      return;
    }
    const content = cellContentFromHit(nearest);
    if (content === null) {
      hideCellCard();
      return;
    }
    const keys = cellInfoKeys(content);
    showCellCard(t(keys.name), t(keys.explanation));
  }

  /**
   * The frame whose top bar is under the pointer, or null. The pick goes through
   * both the hive and the rack, so a rack frame in front of the hive hides it
   * and a hive frame in front of the rack keeps the rack from being picked.
   */
  function pickTopBar(event: PointerEvent): PickedFrame | null {
    const nearest = picker.nearest(event, camera, domElement, pickRoots);
    if (!nearest || !isPartOf(nearest.object, hive.root)) {
      return null;
    }

    const frame = frameFrom(nearest.object);
    if (!frame) {
      return null;
    }

    const kind = frame.userData.frameKind;
    const number = frame.userData.frameNumber;
    if ((kind !== 'brood' && kind !== 'super') || typeof number !== 'number') {
      return null;
    }
    if (!isTopBarHit(nearest.object, frame, kind)) {
      return null;
    }
    return { frame, kind, number };
  }

  /**
   * The frame hanging on the rack under the pointer, or null. The pick goes
   * through both roots, so a frame hidden behind the hive cannot be grabbed
   * through it.
   */
  function pickRackFrame(event: PointerEvent): PickedFrame | null {
    const nearest = picker.nearest(event, camera, domElement, pickRoots);
    if (!nearest || !isPartOf(nearest.object, rack)) {
      return null;
    }

    const frame = frameFrom(nearest.object);
    if (!frame || frame.parent !== rack) {
      return null;
    }

    const kind = frame.userData.frameKind;
    const number = frame.userData.frameNumber;
    if ((kind !== 'brood' && kind !== 'super') || typeof number !== 'number') {
      return null;
    }
    return { frame, kind, number };
  }

  /** Where a frame's centre sits in the world when it is in its own box slot. */
  function homeCentre(home: FrameHome, halfFrame: number): Vector3 {
    const centre = home.position.clone();
    centre.y += halfFrame;
    home.parent.updateWorldMatrix(true, false);
    return home.parent.localToWorld(centre);
  }

  /** A domain stage and the later instance-buffer stage never share a draw. */
  function prepareBees(frame: HeldFrame, face: FrameFace): void {
    const prep = face === frame.firstFace ? frame.firstBeePrep : frame.otherBeePrep;
    if (prep === null) return;
    if (prep.bees === null) {
      prep.step();
      return;
    }
    const swarm = createBeeSwarm(prep.bees, options.beeModels, frame.kind, face, prep.court);
    frame.comb.attachToFace(face, swarm);
    frame.bees.push(swarm);
    prep.dispose();
    if (face === frame.firstFace) frame.firstBeePrep = null;
    else frame.otherBeePrep = null;
  }

  /** Puts the frame tree back exactly where it came from, without animation. */
  function remountFrame(returning: HeldFrame): void {
    returning.firstBeePrep?.dispose();
    returning.otherBeePrep?.dispose();
    returning.bees.forEach(disposeBeeSwarm);
    returning.comb.group.removeFromParent();
    returning.comb.dispose();
    returning.pivot.removeFromParent();
    returning.frame.removeFromParent();
    returning.home.parent.add(returning.frame);
    returning.frame.position.copy(returning.home.position);
    returning.frame.quaternion.copy(returning.home.quaternion);
    // The tier may have changed while the frame was out, so reapply the
    // frame-shadow setting when it goes back into the hive (R6).
    setFrameShadowCasting(returning.frame, qualitySettings(options.getQualityTier()).frameShadows);
  }

  function lift(picked: PickedFrame, fromRack: boolean): boolean {
    const { frame, kind, number } = picked;
    if (held !== null || motion !== null) {
      return false;
    }
    // A frame on the rack comes back into the hand freely; one in a box needs
    // its box open and in place on the hive (R8).
    if (!fromRack && !canLift(kind)) {
      return false;
    }
    const home = homes.get(frame);
    if (!home) {
      return false;
    }
    hideCellCard();

    const box = kind === 'super' ? dimensions.superBox : dimensions.broodBox;
    const frameDims = kind === 'super' ? dimensions.superFrame : dimensions.broodFrame;
    const halfFrame = millimetresToMetres(box.frameHeight) / 2;

    hive.root.updateWorldMatrix(true, true);
    rack.updateWorldMatrix(true, true);

    const worldOrigin = frame.getWorldPosition(new Vector3());
    const pivot = new Group();
    pivot.name = kind === 'super' ? HELD_SUPER_FRAME_NODE : HELD_BROOD_FRAME_NODE;
    hive.root.add(pivot);
    pivot.position.set(worldOrigin.x, worldOrigin.y + halfFrame, worldOrigin.z);
    pivot.attach(frame);
    // A frame lifted from the rack hangs a quarter turn round; bring it back to
    // the same orientation as a frame lifted from the box while it rises.
    const frameStartQuaternion = frame.quaternion.clone();
    const frameNeutral = new Quaternion();

    racked.delete(frame);

    // A frame from the rack brings its comb along; one from a box gets a new one.
    let comb = rackCombs.get(frame);
    let waitForOtherFace = false;
    const firstFace = frame.worldToLocal(camera.position.clone()).x >= 0 ? 'front' : 'back';
    rackCombs.delete(frame);
    if (comb) {
      removeRackCombPicker(comb);
    } else {
      const tier = options.getQualityTier();
      waitForOtherFace = firstFace === 'back';
      comb = createIncrementalComb(kind, number, tier, firstFace);
      comb.group.position.y = millimetresToMetres(
        (frameDims.bottomBarThickness + box.frameHeight - frameDims.topBarThickness) / 2,
      );
      frame.add(comb.group);
      comb.setPreparationPosition(COMB_OFFSCREEN_Y);
    }

    // Full bee models stand on the comb only while the frame is in the hand:
    // ADR 0005 calls for simplified bees elsewhere, so on the rack they stay
    // hidden, with their buffers, until that slice arrives. The other face's
    // bees wait for the rise, so the two are not generated in one draw (R16).
    const bees = rackBees.get(frame) ?? [];
    rackBees.delete(frame);
    comb.setAttachmentsShown(true);
    const firstBeePrep = bees.length === 0 ? prepareFaceBees(kind, number, firstFace) : null;

    const savedCameraPosition = camera.position.clone();
    const savedTarget = controls.target.clone();
    controls.enabled = false;

    const focus = pivot.position.clone();
    focus.y += frameLiftHeight;
    const cameraEnd = focus
      .clone()
      .add(
        new Vector3(
          closeUpDistance,
          closeUpDistance * CAMERA_RISE_RATIO,
          closeUpDistance * CAMERA_FORWARD_RATIO,
        ),
      );
    const cameraOffset = cameraEnd.clone().sub(focus);
    const label = frameLabel(kind, number, box.frameCount);

    held = {
      frame,
      kind,
      home,
      halfFrame,
      pivot,
      comb,
      bees,
      firstBeePrep,
      otherBeePrep: null,
      firstCombSteps: 0,
      otherCombReady: fromRack,
      savedCameraPosition,
      savedTarget,
      cameraOffset,
      view: { centre: { y: 0, z: 0 }, zoom: 1 },
      firstFaceBuilt: fromRack,
      bothFacesSubmitted: fromRack,
      otherFaceBuilt: fromRack,
      waitForOtherFace,
      firstFace,
      liftFinished: false,
      finishLift: () => {},
    };

    // Keep the frame still until its camera-facing face has been submitted;
    // the other face is submitted out of view during the first lift frames.
    const timeline = gsap.timeline({ paused: !fromRack });
    timeline.to(
      pivot.position,
      { y: focus.y, duration: LIFT_DURATION_SECONDS, ease: 'sine.inOut' },
      0,
    );
    timeline.to(
      camera.position,
      {
        x: cameraEnd.x,
        y: cameraEnd.y,
        z: cameraEnd.z,
        duration: LIFT_DURATION_SECONDS,
        ease: 'sine.inOut',
      },
      0,
    );
    timeline.to(
      controls.target,
      {
        x: focus.x,
        y: focus.y,
        z: focus.z,
        duration: LIFT_DURATION_SECONDS,
        ease: 'sine.inOut',
        onUpdate: () => camera.lookAt(controls.target),
      },
      0,
    );
    if (!frameStartQuaternion.equals(frameNeutral)) {
      const turn = { progress: 0 };
      timeline.to(
        turn,
        {
          progress: 1,
          duration: LIFT_DURATION_SECONDS,
          ease: 'sine.inOut',
          onUpdate: () =>
            frame.quaternion.slerpQuaternions(frameStartQuaternion, frameNeutral, turn.progress),
        },
        0,
      );
    }
    const finishLift = (): void => {
      if (held?.liftFinished !== true || !held.bothFacesSubmitted || motion !== timeline) return;
      frame.quaternion.copy(frameNeutral);
      motion = null;
      // Offer the ways to work on the frame only once it has arrived, so the
      // buttons never ignore the first click during the lift.
      showHeldControls(label, kind);
    };
    held.finishLift = finishLift;
    timeline.eventCallback('onComplete', () => {
      if (held?.frame === frame) held.liftFinished = true;
      finishLift();
    });
    motion = timeline;
    return true;
  }

  function showHeldControls(label: string, kind: FrameKind): void {
    const actions = [
      {
        text: t('frame.turn'),
        onAction: () => {
          turnFrame();
        },
      },
      {
        text: t('frame.hang'),
        onAction: () => {
          hangHeld();
        },
      },
    ];
    // Put back only when the frame's own box is on the hive and opened as far
    // as extraction requires (R8, R12): a frame never goes into a closed box or
    // into a box lying on the ground.
    if (canPutBack(kind)) {
      actions.push({
        text: t('frame.putBack'),
        onAction: () => {
          putBackHeld();
        },
      });
    }
    overlay.showFrameControls(label, actions);
    overlay.setStatus(t('frame.hint'));
  }

  function hideHeldControls(): void {
    overlay.hideFrameControls();
    overlay.setStatus(t('scene.hint'));
  }

  /**
   * Hangs the held frame in the lowest free rack slot (R11.a), then returns the
   * camera to the hive so any other frame can be pulled out next. A frame on
   * the rack keeps its comb on show, as the user decided; only an invisible
   * box answers taps on it, so picking stays cheap.
   */
  function hangHeld(): boolean {
    if (held === null || motion !== null) {
      return false;
    }
    const hanging = held;
    const slot = nextFreeFrameRackSlot(new Set(racked.values()));
    if (slot === null) {
      return false;
    }
    hideCellCard();
    hideHeldControls();

    rack.updateWorldMatrix(true, true);
    const slotPosition = frameRackSlotPosition(hanging.kind, slot);
    const target = rack.localToWorld(
      new Vector3(slotPosition.x, slotPosition.y + hanging.halfFrame, slotPosition.z),
    );
    const startQuaternion = hanging.pivot.quaternion.clone();
    const { centre } = hanging.view;
    const turn = { progress: 0 };

    const timeline = gsap.timeline();
    // Turn the frame to hang straight first, while it is still clear of the
    // rails, and only then move it over and restore the camera. Moving a tilted
    // frame would drag it through the rails and the neighbouring frames.
    timeline.to(
      turn,
      {
        progress: 1,
        duration: UPRIGHT_DURATION_SECONDS,
        ease: 'sine.inOut',
        onUpdate: () => {
          hanging.pivot.quaternion.slerpQuaternions(startQuaternion, rackQuaternion, turn.progress);
          recentre(hanging, centre, turn.progress);
        },
      },
      0,
    );
    timeline.to(
      hanging.pivot.position,
      {
        x: target.x,
        y: target.y,
        z: target.z,
        duration: RETURN_DURATION_SECONDS,
        ease: 'sine.inOut',
      },
      UPRIGHT_DURATION_SECONDS,
    );
    timeline.to(
      camera.position,
      {
        x: hanging.savedCameraPosition.x,
        y: hanging.savedCameraPosition.y,
        z: hanging.savedCameraPosition.z,
        duration: RETURN_DURATION_SECONDS,
        ease: 'sine.inOut',
      },
      UPRIGHT_DURATION_SECONDS,
    );
    timeline.to(
      controls.target,
      {
        x: hanging.savedTarget.x,
        y: hanging.savedTarget.y,
        z: hanging.savedTarget.z,
        duration: RETURN_DURATION_SECONDS,
        ease: 'sine.inOut',
        onUpdate: () => camera.lookAt(controls.target),
      },
      UPRIGHT_DURATION_SECONDS,
    );
    timeline.eventCallback('onComplete', () => {
      hanging.pivot.quaternion.copy(rackQuaternion);
      // A racked frame shows its comb without the full bee models until the
      // level-of-detail slice adds the simplified bees (ADR 0005, SPEC §5.2).
      hanging.comb.setAttachmentsShown(false);
      rackBees.set(hanging.frame, hanging.bees);
      addRackCombPicker(hanging.comb, hanging.kind);
      rackCombs.set(hanging.frame, hanging.comb);
      hanging.frame.removeFromParent();
      rack.add(hanging.frame);
      hanging.frame.position.set(slotPosition.x, slotPosition.y, slotPosition.z);
      hanging.frame.quaternion.copy(rackQuaternion);
      hanging.pivot.removeFromParent();
      racked.set(hanging.frame, slot);

      controls.enabled = true;
      controls.update();

      if (held === hanging) {
        held = null;
      }
      if (motion === timeline) {
        motion = null;
      }
      options.requestRender();
    });
    motion = timeline;
    return true;
  }

  /**
   * Turns the held frame over the way a beekeeper does: a half turn around the
   * vertical axis through its top bar, so the comb stays vertical throughout
   * (R9.b). A press while another turn or the lift/return runs is ignored, and
   * every press flips the face shown, also after a free drag. The view goes back
   * to the middle of the frame on the way, and keeps its zoom.
   */
  function turnFrame(): boolean {
    if (held === null || motion !== null) {
      return false;
    }
    hideCellCard();
    const turning = held;
    const start = turning.pivot.quaternion.clone();
    const yaw = new Quaternion();
    const { centre } = turning.view;
    const turn = { progress: 0 };
    const apply = (): void => {
      yaw.setFromAxisAngle(WORLD_UP, Math.PI * turn.progress);
      turning.pivot.quaternion.copy(start).premultiply(yaw);
      recentre(turning, centre, turn.progress);
    };

    const timeline = gsap.timeline();
    timeline.to(turn, {
      progress: 1,
      duration: TURN_DURATION_SECONDS,
      ease: 'sine.inOut',
      onUpdate: apply,
    });
    timeline.eventCallback('onComplete', () => {
      turn.progress = 1;
      apply();
      if (motion === timeline) {
        motion = null;
      }
      options.requestRender();
    });
    motion = timeline;
    return true;
  }

  function putBackHeld(): boolean {
    if (held === null || motion !== null || !canPutBack(held.kind)) {
      return false;
    }
    hideCellCard();
    const returning = held;
    hideHeldControls();

    const startQuaternion = returning.pivot.quaternion.clone();
    const { centre } = returning.view;
    const neutralQuaternion = new Quaternion();
    const returnCentre = homeCentre(returning.home, returning.halfFrame);
    const turn = { progress: 0 };

    const timeline = gsap.timeline();
    // Turn the frame upright first, while it is still above the rim, and only
    // then lower it and pull the camera back. Doing both at once would drag a
    // tilted frame through the box walls and the neighbouring frames.
    timeline.to(
      turn,
      {
        progress: 1,
        duration: UPRIGHT_DURATION_SECONDS,
        ease: 'sine.inOut',
        onUpdate: () => {
          returning.pivot.quaternion.slerpQuaternions(
            startQuaternion,
            neutralQuaternion,
            turn.progress,
          );
          recentre(returning, centre, turn.progress);
        },
      },
      0,
    );
    timeline.to(
      returning.pivot.position,
      {
        x: returnCentre.x,
        y: returnCentre.y,
        z: returnCentre.z,
        duration: RETURN_DURATION_SECONDS,
        ease: 'sine.inOut',
      },
      UPRIGHT_DURATION_SECONDS,
    );
    timeline.to(
      camera.position,
      {
        x: returning.savedCameraPosition.x,
        y: returning.savedCameraPosition.y,
        z: returning.savedCameraPosition.z,
        duration: RETURN_DURATION_SECONDS,
        ease: 'sine.inOut',
      },
      UPRIGHT_DURATION_SECONDS,
    );
    timeline.to(
      controls.target,
      {
        x: returning.savedTarget.x,
        y: returning.savedTarget.y,
        z: returning.savedTarget.z,
        duration: RETURN_DURATION_SECONDS,
        ease: 'sine.inOut',
        onUpdate: () => camera.lookAt(controls.target),
      },
      UPRIGHT_DURATION_SECONDS,
    );
    timeline.eventCallback('onComplete', () => {
      returning.pivot.quaternion.copy(neutralQuaternion);
      remountFrame(returning);

      controls.enabled = true;
      controls.update();

      if (held === returning) {
        held = null;
      }
      if (motion === timeline) {
        motion = null;
      }
      options.requestRender();
    });
    motion = timeline;
    return true;
  }

  function rotateHeld(deltaX: number, deltaY: number): void {
    if (held === null) {
      return;
    }
    if (deltaX !== 0 || deltaY !== 0) {
      hideCellCard();
    }

    // Horizontal drag turns the frame around the world up axis; vertical drag
    // tips it around the camera's right vector, so up and down move the comb
    // toward and away from the viewer instead of rolling it in the screen plane.
    rotation.setFromAxisAngle(WORLD_UP, deltaX * DRAG_RADIANS_PER_PIXEL);
    held.pivot.quaternion.premultiply(rotation);

    camera.getWorldDirection(cameraForward);
    cameraRight.crossVectors(cameraForward, WORLD_UP);
    if (cameraRight.lengthSq() < 1e-6) {
      cameraRight.set(1, 0, 0);
    } else {
      cameraRight.normalize();
    }
    rotation.setFromAxisAngle(cameraRight, deltaY * DRAG_RADIANS_PER_PIXEL);
    held.pivot.quaternion.premultiply(rotation);

    // A moved view stays on its point of the comb while the frame turns.
    placeCamera(held);
    options.requestRender();
  }

  /** The point of the frame in the middle of the view, in the world. */
  function viewCentre(frame: HeldFrame): Vector3 {
    const { y, z } = frame.view.centre;
    return new Vector3(0, y, z).applyQuaternion(frame.pivot.quaternion).add(frame.pivot.position);
  }

  /** How far the view reaches over the frame, and where the camera cannot go. */
  function frameExtent({ kind, halfFrame }: HeldFrame): FrameExtent {
    const box = kind === 'super' ? dimensions.superBox : dimensions.broodBox;
    const { comb, droneBee } = dimensions;
    const faceDepth = comb.midribThickness / 2 + comb.cellDepth;
    // The tallest thing on the comb is a drone standing on a drone capping.
    const standing = comb.droneCappingHeight + droneBee.bodyHeight + droneBee.furLength;
    // From the camera to a corner of its near plane, which cuts what it enters.
    const halfView = Math.tan(MathUtils.degToRad(camera.fov) / 2);
    const clearance = camera.near * Math.hypot(1, halfView, halfView * camera.aspect);
    return {
      halfHeight: halfFrame,
      halfWidth: millimetresToMetres(box.frameWidth) / 2,
      faceDepth: millimetresToMetres(faceDepth),
      keepOut: {
        x: millimetresToMetres(faceDepth + standing) + clearance,
        y: halfFrame + clearance,
        z: millimetresToMetres(box.topBarLength) / 2 + clearance,
      },
    };
  }

  /**
   * Points the close-up camera at the middle of the view. It always looks the
   * same way, so only its position follows the view and the turned frame, and
   * it never stands inside the frame.
   */
  function placeCamera(frame: HeldFrame): void {
    const offset = frame.cameraOffset
      .clone()
      .applyQuaternion(frame.pivot.quaternion.clone().invert());
    const scale = cameraScale(frame.view, offset, frameExtent(frame));
    controls.target.copy(viewCentre(frame));
    camera.position.copy(controls.target).addScaledVector(frame.cameraOffset, scale);
    camera.lookAt(controls.target);
  }

  /**
   * Brings the view back to the middle of the frame while the frame turns on its
   * own. Cubed, so it is almost centred by the time the frame is edge-on, where
   * the camera would otherwise have to back away farther.
   */
  function recentre(frame: HeldFrame, from: FramePoint, progress: number): void {
    const left = (1 - progress) ** 3;
    frame.view = { centre: { y: from.y * left, z: from.z * left }, zoom: frame.view.zoom };
    placeCamera(frame);
  }

  /** The ray through a point of the page, in the axes of a turned frame. */
  function frameRay(point: Vector2, toFrame: Quaternion): Vector3 {
    const { x, y } = canvasCoordinates(point.x, point.y, domElement, new Vector2());
    const halfHeight = Math.tan(MathUtils.degToRad(camera.fov) / 2);
    return new Vector3(x * halfHeight * camera.aspect, y * halfHeight, -1)
      .applyQuaternion(camera.quaternion)
      .applyQuaternion(toFrame);
  }

  /**
   * Zooms the close-up view and moves it across the frame in one step, keeping
   * the comb that was under `from` under `to` (R9.c, SPEC §6.3).
   */
  function moveView(from: Vector2, to: Vector2, zoom: number): void {
    if (held === null) {
      return;
    }
    const panned = !from.equals(to);
    if (!panned && clampZoom(zoom) === held.view.zoom) {
      return;
    }
    if (panned) {
      hideCellCard();
    }
    const toFrame = held.pivot.quaternion.clone().invert();
    held.view = moveCloseUp(
      held.view,
      {
        cameraOffset: held.cameraOffset.clone().applyQuaternion(toFrame),
        from: frameRay(from, toFrame),
        to: frameRay(to, toFrame),
        zoom,
      },
      frameExtent(held),
    );
    placeCamera(held);
    options.requestRender();
  }

  function onWheel(event: WheelEvent): void {
    if (held === null || motion !== null) {
      return;
    }
    event.preventDefault();
    const point = new Vector2(event.clientX, event.clientY);
    moveView(point, point, held.view.zoom * Math.exp(event.deltaY * WHEEL_ZOOM_RATE));
  }

  /** The right button moves the view of a held frame, so it opens no menu. */
  function onContextMenu(event: Event): void {
    if (held !== null) {
      event.preventDefault();
    }
  }

  /** The distance between the first two fingers and the point between them. */
  function pinchPose(): { span: number; middle: Vector2 } | null {
    const [first, second] = [...activePointers.values()];
    if (!first || !second) {
      return null;
    }
    return { span: first.distanceTo(second), middle: first.clone().lerp(second, 0.5) };
  }

  function beginPinch(frame: HeldFrame): void {
    const pose = pinchPose();
    pinch = pose && {
      startSpan: pose.span,
      startZoom: frame.view.zoom,
      middle: pose.middle,
    };
    rotating = false;
    pressPointerId = null;
    panPointerId = null;
  }

  /**
   * The zoom follows the span since the gesture began, not since the last move:
   * the fingers report one at a time, so at a zoom limit the small changes of
   * span of a plain pan would otherwise add up to a zoom.
   */
  function movePinch(current: Pinch): void {
    const pose = pinchPose();
    if (!pose) {
      return;
    }
    const scale = pose.span > 0 && current.startSpan > 0 ? current.startSpan / pose.span : 1;
    moveView(current.middle, pose.middle, current.startZoom * scale);
    current.middle = pose.middle;
  }

  function handleTap(event: PointerEvent): void {
    if (held !== null || motion !== null) {
      return;
    }
    // A frame on the rack comes back into the hand when touched (R11.b).
    const rackPick = pickRackFrame(event);
    if (rackPick !== null) {
      lift(rackPick, true);
      return;
    }
    const picked = pickTopBar(event);
    if (picked === null || !canLift(picked.kind)) {
      return;
    }
    lift(picked, false);
  }

  function onPointerDown(event: PointerEvent): void {
    activePointers.set(event.pointerId, new Vector2(event.clientX, event.clientY));

    if (held !== null && motion === null && activePointers.size >= 2) {
      beginPinch(held);
      return;
    }

    if (held !== null && motion === null && event.isPrimary && event.button === RIGHT_BUTTON) {
      panPointerId = event.pointerId;
      panPoint.set(event.clientX, event.clientY);
      pressPointerId = null;
      rotating = false;
      // The drag goes on, and its end is seen, also outside the canvas.
      domElement.setPointerCapture(event.pointerId);
      return;
    }

    if (!event.isPrimary || event.button !== 0) {
      pressPointerId = null;
      rotating = false;
      return;
    }
    pressX = event.clientX;
    pressY = event.clientY;
    pressPointerId = event.pointerId;

    if (held !== null && motion === null) {
      rotating = true;
      lastX = event.clientX;
      lastY = event.clientY;
    }
  }

  function onPointerMove(event: PointerEvent): void {
    const tracked = activePointers.get(event.pointerId);
    if (tracked) {
      tracked.set(event.clientX, event.clientY);
    }

    if (pinch !== null || event.pointerId === panPointerId) {
      if (held === null || motion !== null) {
        // A button pressed mid-gesture took the view over: the gesture is done.
        pinch = null;
        panPointerId = null;
      } else if (pinch !== null) {
        movePinch(pinch);
      } else {
        const point = new Vector2(event.clientX, event.clientY);
        moveView(panPoint, point, held.view.zoom);
        panPoint.copy(point);
      }
      return;
    }

    if (!rotating || event.pointerId !== pressPointerId) {
      return;
    }
    const deltaX = event.clientX - lastX;
    const deltaY = event.clientY - lastY;
    lastX = event.clientX;
    lastY = event.clientY;
    rotateHeld(deltaX, deltaY);
  }

  function onPointerUp(event: PointerEvent): void {
    activePointers.delete(event.pointerId);

    if (event.pointerId === panPointerId) {
      panPointerId = null;
      return;
    }

    if (pinch !== null) {
      // With a third finger down, the two left go on from where they are.
      pinch = null;
      if (held !== null && motion === null && activePointers.size >= 2) {
        beginPinch(held);
      }
      return;
    }

    if (pressPointerId === null || event.pointerId !== pressPointerId) {
      return;
    }

    rotating = false;
    pressPointerId = null;

    const travelled = Math.hypot(event.clientX - pressX, event.clientY - pressY);
    if (travelled > TAP_TOLERANCE_PIXELS) {
      return;
    }
    // A tap while a frame is held identifies a cell; otherwise it lifts a
    // frame, takes one off the rack or opens the hive.
    if (held !== null) {
      if (motion === null) {
        identifyCell(event);
      }
      return;
    }
    handleTap(event);
  }

  function onPointerCancel(event: PointerEvent): void {
    activePointers.delete(event.pointerId);
    pinch = null;
    panPointerId = null;
    pressPointerId = null;
    rotating = false;
  }

  /**
   * Picks the next frame the scripted benchmark can work on: a frame hanging on
   * the rack first, so it can be put back, then a central brood frame of the
   * open brood box, whose comb carries every cell content. Never reaches into a
   * closed box, so the benchmark keeps the same rules as a tap (R8).
   */
  function liftNextFrame(): boolean {
    if (held !== null || motion !== null) {
      return false;
    }

    for (const frame of racked.keys()) {
      const kind = frame.userData.frameKind;
      const number = frame.userData.frameNumber;
      if ((kind === 'brood' || kind === 'super') && typeof number === 'number') {
        return lift({ frame, kind, number }, true);
      }
    }

    if (!canLift('brood')) {
      return false;
    }

    let fallback: PickedFrame | null = null;
    for (const [frame, home] of homes) {
      // A frame still out of its slot is held or racked, never lifted again.
      if (frame.parent !== home.parent) {
        continue;
      }
      const kind = frame.userData.frameKind;
      const number = frame.userData.frameNumber;
      if (kind !== 'brood' || typeof number !== 'number') {
        continue;
      }
      const picked: PickedFrame = { frame, kind: 'brood', number };
      if (springFrameRole(number) === 'brood') {
        return lift(picked, false);
      }
      fallback ??= picked;
    }

    return fallback !== null ? lift(fallback, false) : false;
  }

  domElement.addEventListener('pointerdown', onPointerDown);
  domElement.addEventListener('pointermove', onPointerMove);
  domElement.addEventListener('pointerup', onPointerUp);
  domElement.addEventListener('pointercancel', onPointerCancel);
  domElement.addEventListener('wheel', onWheel, { passive: false });
  domElement.addEventListener('contextmenu', onContextMenu);

  return {
    get isAnimating(): boolean {
      return motion !== null;
    },

    get isPreparing(): boolean {
      return (
        held !== null &&
        (!held.firstFaceBuilt || (held.waitForOtherFace && !held.bothFacesSubmitted))
      );
    },

    get isHeld(): boolean {
      return held !== null;
    },

    get focusPoint(): Vector3 | null {
      if (held === null) {
        return null;
      }
      return viewCentre(held);
    },

    get framesOut(): ReadonlySet<FrameKind> {
      const out = new Set<FrameKind>();
      if (held !== null) {
        out.add(held.kind);
      }
      for (const frame of racked.keys()) {
        const kind = frame.userData.frameKind;
        if (kind === 'super' || kind === 'brood') {
          out.add(kind);
        }
      }
      return out;
    },

    liftNextFrame,

    updateView(): void {
      // The two faces look opposite ways, so the camera only ever sees one of
      // them, in hand as on the rack: follow it as it orbits (R16).
      for (const comb of rackCombs.values()) {
        comb.updateFacing(camera.position);
      }
      if (held !== null) {
        for (const swarm of held.bees) poseCourt(swarm, options.beeModels.seconds);
        if (!held.firstFaceBuilt) {
          // Keep the frame still until both comb and bees have submitted
          // their camera-facing face offscreen. The first two comb draws do
          // their own heavy work; later draws carry one bee stage apiece.
          if (!held.comb.firstFaceReady) {
            held.comb.prepareStep();
            held.firstCombSteps += 1;
          }
          if (held.firstCombSteps > 2) prepareBees(held, held.firstFace);
          held.firstFaceBuilt = held.comb.firstFaceReady && held.bees.length > 0;
        } else {
          const otherSubmitted = held.otherFaceBuilt;
          if (held.bees.length === 1 && held.otherBeePrep === null && !held.otherFaceBuilt) {
            const otherFace = held.firstFace === 'front' ? 'back' : 'front';
            held.otherBeePrep = prepareFaceBees(
              held.kind,
              held.frame.userData.frameNumber as number,
              otherFace,
            );
          }
          if (!held.otherFaceBuilt) {
            if (!held.otherCombReady) held.otherCombReady = held.comb.prepareStep(1);
            const otherFace = held.firstFace === 'front' ? 'back' : 'front';
            prepareBees(held, otherFace);
            // Both the cells and bee instances get one complete offscreen
            // draw before the face can turn toward the camera.
            held.otherFaceBuilt = held.otherCombReady && held.bees.length === 2;
          }
          if (held.waitForOtherFace && !held.bothFacesSubmitted) {
            // The camera will end on the opposite side. Keep the whole comb
            // offscreen until that side has also had a complete draw.
            if (otherSubmitted) {
              held.bothFacesSubmitted = true;
            }
            return;
          }
          if (held.comb.isOffscreen) {
            held.comb.setPreparationPosition(null);
            if (!held.waitForOtherFace) held.comb.setOtherFacePreparationPosition(COMB_OFFSCREEN_Y);
            motion?.play();
          }
          if (!held.bothFacesSubmitted) {
            if (otherSubmitted) {
              // The completed face was drawn offscreen on the previous tick.
              held.comb.setOtherFacePreparationPosition(null);
              held.bothFacesSubmitted = true;
            }
          }
          held.comb.updateFacing(camera.position);
          held.finishLift();
        }
      }
    },

    beesInView(): boolean {
      // Only the held frame carries full bee models in this slice; a racked
      // frame has no live bees to keep the scene drawing (ADR 0005).
      return held !== null;
    },

    turnFrame,

    hangFrame(): boolean {
      return hangHeld();
    },

    putBackFrame(): boolean {
      return putBackHeld();
    },

    dispose(): void {
      domElement.removeEventListener('pointerdown', onPointerDown);
      domElement.removeEventListener('pointermove', onPointerMove);
      domElement.removeEventListener('pointerup', onPointerUp);
      domElement.removeEventListener('pointercancel', onPointerCancel);
      domElement.removeEventListener('wheel', onWheel);
      domElement.removeEventListener('contextmenu', onContextMenu);
      motion?.kill();
      motion = null;
      rotating = false;
      pressPointerId = null;
      activePointers.clear();
      pinch = null;
      panPointerId = null;
      hideCellCard();

      if (held !== null) {
        const returning = held;
        remountFrame(returning);
        camera.position.copy(returning.savedCameraPosition);
        controls.target.copy(returning.savedTarget);
        camera.lookAt(controls.target);
        controls.enabled = true;
        controls.update();
        hideHeldControls();
        if (held === returning) {
          held = null;
        }
        options.requestRender();
      }

      for (const comb of rackCombs.values()) {
        removeRackCombPicker(comb);
        comb.group.removeFromParent();
        comb.dispose();
      }
      rackCombs.clear();
      for (const swarms of rackBees.values()) {
        swarms.forEach(disposeBeeSwarm);
      }
      rackBees.clear();
    },
  };
}
