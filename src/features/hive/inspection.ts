import { gsap } from 'gsap';
import { Vector3, type Camera, type Object3D } from 'three';
import { ScenePicker, isPartOf } from '../../core/pick';
import type { FrameKind } from '../../domain/comb';
import { dimensions, millimetresToMetres } from '../../domain/dimensions';
import {
  canExtractFrames as canExtractBoxFrames,
  canRemove,
  canReturn,
  createHiveOpeningState,
  focusComponent,
  isRemoved,
  isReturnBlockedByFrames,
  nextToRemove,
  nextToReturn,
  removableComponentCentre,
  removeComponent,
  restingPositions,
  returnComponent,
  type RemovableComponent,
} from '../../domain/hive-opening';
import type { LoadedHive } from './hive';

const MOVE_DURATION_SECONDS = 0.6;
const TAP_TOLERANCE_PIXELS = 8;
/** No box has frames out, so frames never block a component's return. */
const NO_FRAMES_OUT: ReadonlySet<FrameKind> = new Set();

export interface HiveInspection {
  /** Whether a component is currently being lifted or returned. */
  readonly isAnimating: boolean;
  /**
   * Whether frames of a box can be extracted, or put back, right now: the box
   * must still be in place on the hive and opened as far as that frame kind
   * requires (PRD #50, R8). A box set down on the ground keeps its frames.
   */
  canExtractFrames(kind: FrameKind): boolean;
  /**
   * The centre in world space of the component the renderer's depth of field
   * focuses on: the one lifted most recently while it is held or resting, or
   * null when nothing is off the hive.
   */
  readonly focusPoint: Vector3 | null;
  /**
   * Takes off the next component in inspection order, as a tap would. Returns
   * false while another component is moving or when nothing is left.
   */
  removeNext(): boolean;
  /** Puts the last removed component back. Returns false like `removeNext`. */
  returnNext(): boolean;
  /** Removes the pointer listeners. */
  dispose(): void;
}

export interface HiveInspectionOptions {
  /** Whether taps should be handled, e.g. false while a frame is held. */
  canInteract?(): boolean;
  /**
   * Every scene root a tap ray can hit, so the hive is not opened through the
   * rack in front of it. Defaults to the hive root.
   */
  pickRoots?: readonly Object3D[];
  /**
   * The boxes with at least one frame out of place, in hand or on the rack. A
   * component of such a box cannot be put back until its frames are in place
   * (PRD #50, R13). Defaults to no frames out.
   */
  framesOut?(): ReadonlySet<FrameKind>;
  /** Called when a component cannot go back because a frame of its box is out. */
  onReturnBlocked?(component: RemovableComponent): void;
}

/**
 * Lets the user open and close the hive with clicks or taps, in inspection
 * order: roof, inner cover, super and queen excluder come off from the top
 * down and go back on in reverse. A pointer press that turns into a drag is
 * left to the orbit controls.
 */
export function createHiveInspection(
  hive: LoadedHive,
  camera: Camera,
  domElement: HTMLElement,
  options: HiveInspectionOptions = {},
): HiveInspection {
  const picker = new ScenePicker();
  const pickRoots = options.pickRoots ?? [hive.root];
  const focusPoint = new Vector3();
  const resting = restingPositions();
  const liftHeight = millimetresToMetres(dimensions.inspection.liftHeight);

  function restOffset(component: RemovableComponent): Vector3 {
    const installed = hive.installed[component];
    const rest = resting[component];
    return new Vector3(rest.x - installed.x, rest.y - installed.y, rest.z - installed.z);
  }

  let state = createHiveOpeningState();
  let focused: RemovableComponent | null = null;
  let motion: gsap.core.Timeline | null = null;
  let pressX = 0;
  let pressY = 0;
  let pressPointerId: number | null = null;

  function componentFrom(object: Object3D): RemovableComponent | null {
    let current: Object3D | null = object;
    while (current) {
      const component = current.userData.component as RemovableComponent | undefined;
      if (component) {
        return component;
      }
      current = current.parent;
    }
    return null;
  }

  /** Whether an object sits inside a frame, whose top bar lifts it instead. */
  function belongsToFrame(object: Object3D): boolean {
    let current: Object3D | null = object;
    while (current) {
      if (typeof current.userData.frameNumber === 'number') {
        return true;
      }
      current = current.parent;
    }
    return false;
  }

  function pick(event: PointerEvent): RemovableComponent | null {
    const nearest = picker.nearest(event, camera, domElement, pickRoots);
    if (!nearest || !isPartOf(nearest.object, hive.root) || belongsToFrame(nearest.object)) {
      // A frame is picked by its own inspection, not by the component below it,
      // so tapping a super frame does not take the whole super off the hive. A
      // rack object in front of the hive hides it instead of opening it.
      return null;
    }
    return componentFrom(nearest.object);
  }

  function startMotion(component: RemovableComponent, to: Vector3, onComplete?: () => void): void {
    const group = hive.removable[component];
    const from = group.position.clone();
    const travel = { y: from.y };
    const lift = { height: 0 };

    // The y travel and the arc are kept apart so the lift stays on top of the
    // component instead of collapsing at the midpoint of a high stack.
    const applyHeight = (): void => {
      group.position.y = travel.y + lift.height;
    };

    const timeline = gsap.timeline();

    timeline.to(
      group.position,
      { x: to.x, z: to.z, duration: MOVE_DURATION_SECONDS, ease: 'sine.inOut' },
      0,
    );
    timeline.to(
      travel,
      {
        y: to.y,
        duration: MOVE_DURATION_SECONDS,
        ease: 'sine.inOut',
        onUpdate: applyHeight,
      },
      0,
    );
    timeline.to(
      lift,
      {
        height: liftHeight,
        duration: MOVE_DURATION_SECONDS / 2,
        ease: 'sine.out',
        yoyo: true,
        repeat: 1,
        onUpdate: applyHeight,
      },
      0,
    );

    timeline.eventCallback('onComplete', () => {
      if (motion === timeline) {
        motion = null;
      }
      onComplete?.();
    });

    motion = timeline;
  }

  function framesOut(): ReadonlySet<FrameKind> {
    return options.framesOut?.() ?? NO_FRAMES_OUT;
  }

  function isBlockedByFrames(component: RemovableComponent): boolean {
    return isReturnBlockedByFrames(component, framesOut());
  }

  function handleTap(event: PointerEvent): void {
    if (motion) {
      return;
    }

    const component = pick(event);
    if (!component) {
      return;
    }

    if (isRemoved(state, component)) {
      if (!canReturn(state, component)) {
        return;
      }
      // Explain a frames-out block even while a held frame pauses the rest of
      // the hive interaction (R13.a): the tap still reaches this check.
      if (isBlockedByFrames(component)) {
        options.onReturnBlocked?.(component);
        return;
      }
      if (options.canInteract?.() === false) {
        return;
      }
      state = returnComponent(state, component);
      // Keep focusing on the returning piece until it is back in place, then
      // hand the focus to the next most recently lifted component.
      focused = component;
      startMotion(component, new Vector3(0, 0, 0), () => {
        focused = focusComponent(state);
      });
      return;
    }

    if (options.canInteract?.() === false) {
      return;
    }
    if (!canRemove(state, component)) {
      return;
    }
    state = removeComponent(state, component);
    focused = focusComponent(state);
    startMotion(component, restOffset(component));
  }

  function removeNext(): boolean {
    const component = nextToRemove(state);
    if (motion !== null || component === null) {
      return false;
    }

    state = removeComponent(state, component);
    focused = focusComponent(state);
    startMotion(component, restOffset(component));
    return true;
  }

  function returnNext(): boolean {
    const component = nextToReturn(state);
    if (motion !== null || component === null) {
      return false;
    }
    // `component` is the last one removed, so the order alone would let it back;
    // only a frame of its box still being out blocks it.
    if (isBlockedByFrames(component)) {
      options.onReturnBlocked?.(component);
      return false;
    }

    state = returnComponent(state, component);
    // Keep focusing on the returning piece until it is back in place, then hand
    // the focus to the next most recently lifted component.
    focused = component;
    startMotion(component, new Vector3(0, 0, 0), () => {
      focused = focusComponent(state);
    });
    return true;
  }

  function onPointerDown(event: PointerEvent): void {
    if (!event.isPrimary || event.button !== 0) {
      pressPointerId = null;
      return;
    }
    pressX = event.clientX;
    pressY = event.clientY;
    pressPointerId = event.pointerId;
  }

  function onPointerUp(event: PointerEvent): void {
    if (pressPointerId === null || event.pointerId !== pressPointerId) {
      return;
    }

    const travelled = Math.hypot(event.clientX - pressX, event.clientY - pressY);
    pressPointerId = null;

    if (travelled > TAP_TOLERANCE_PIXELS) {
      return;
    }
    handleTap(event);
  }

  function onPointerCancel(): void {
    pressPointerId = null;
  }

  domElement.addEventListener('pointerdown', onPointerDown);
  domElement.addEventListener('pointerup', onPointerUp);
  domElement.addEventListener('pointercancel', onPointerCancel);

  return {
    get isAnimating(): boolean {
      return motion !== null;
    },

    canExtractFrames(kind: FrameKind): boolean {
      return canExtractBoxFrames(state, kind);
    },

    get focusPoint(): Vector3 | null {
      if (focused === null) {
        return null;
      }
      const centre = removableComponentCentre(
        focused,
        hive.installed[focused],
        hive.removable[focused].position,
      );
      focusPoint.set(centre.x, centre.y, centre.z);
      hive.root.updateWorldMatrix(true, false);
      return hive.root.localToWorld(focusPoint);
    },

    removeNext,
    returnNext,

    dispose(): void {
      domElement.removeEventListener('pointerdown', onPointerDown);
      domElement.removeEventListener('pointerup', onPointerUp);
      domElement.removeEventListener('pointercancel', onPointerCancel);
      motion?.kill();
      motion = null;
    },
  };
}
