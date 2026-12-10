import { gsap } from 'gsap';
import {
  Group,
  Quaternion,
  Raycaster,
  Vector2,
  Vector3,
  type Object3D,
  type PerspectiveCamera,
} from 'three';
import type { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { t } from '../../core/i18n';
import { dimensions, millimetresToMetres } from '../../domain/dimensions';
import type { FrameKind } from '../../domain/comb';
import { BROOD_FRAME_NODES, SUPER_FRAME_NODES } from '../../domain/model-contract';
import { createComb, createSuperComb, type CombMesh } from '../comb/comb';
import type { LoadedHive } from '../hive/hive';
import type { Overlay } from '../ui/overlay';

const LIFT_DURATION_SECONDS = 0.8;
/** Time spent turning a held frame upright before it starts to descend. */
const UPRIGHT_DURATION_SECONDS = 0.3;
const RETURN_DURATION_SECONDS = 0.7;
const TAP_TOLERANCE_PIXELS = 8;
const DRAG_RADIANS_PER_PIXEL = 0.008;
/** How far the close-up camera rises above the held frame, per metre of distance. */
const CAMERA_RISE_RATIO = 0.08;
/** How far the close-up camera stands in front of the held frame, per metre. */
const CAMERA_FORWARD_RATIO = 0.12;
const WORLD_UP = new Vector3(0, 1, 0);

/** The top-bar node whose tap lifts a frame of each kind. */
const FRAME_TOP_BARS: Record<FrameKind, string> = {
  brood: BROOD_FRAME_NODES.topBar,
  super: SUPER_FRAME_NODES.topBar,
};

export interface FrameInspectionOptions {
  readonly hive: LoadedHive;
  readonly camera: PerspectiveCamera;
  readonly controls: OrbitControls;
  readonly domElement: HTMLElement;
  readonly overlay: Overlay;
  /** Whether a brood frame can be pulled out yet (super and excluder off). */
  canLiftBrood(): boolean;
  /** Whether a super frame can be pulled out yet (inner cover off, super on). */
  canLiftSuper(): boolean;
  /** Asks for a frame after a drag the render loop cannot see. */
  requestRender(): void;
}

export interface FrameInspection {
  /** Whether a frame is being lifted or put back right now. */
  readonly isAnimating: boolean;
  /** Whether a frame is out of the box in the close-up view. */
  readonly isHeld: boolean;
  /**
   * The world-space centre of the frame in hand, for the depth of field, or
   * null when no frame is held (SPEC §12.1).
   */
  readonly focusPoint: Vector3 | null;
  /** Removes the pointer listeners and restores a held frame. */
  dispose(): void;
}

interface HeldFrame {
  readonly frame: Object3D;
  readonly parent: Object3D;
  readonly originalPosition: Vector3;
  readonly originalQuaternion: Quaternion;
  readonly pivot: Group;
  readonly comb: CombMesh;
  readonly slotCentreY: number;
  readonly savedCameraPosition: Vector3;
  readonly savedTarget: Vector3;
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
 * camera follows, dragging turns the frame freely and a button puts it back in
 * its own slot. Brood frames need the super and queen excluder off; super frames
 * need the inner cover off with the super still in place (PRD #50, R8), and both
 * wait while another hive animation is running.
 */
export function createFrameInspection(options: FrameInspectionOptions): FrameInspection {
  const { hive, camera, controls, domElement, overlay } = options;
  const raycaster = new Raycaster();
  const pointer = new Vector2();
  const rotation = new Quaternion();
  const cameraForward = new Vector3();
  const cameraRight = new Vector3();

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

  function canLift(kind: FrameKind): boolean {
    return kind === 'super' ? options.canLiftSuper() : options.canLiftBrood();
  }

  function pickTopBar(event: PointerEvent): PickedFrame | null {
    const rect = domElement.getBoundingClientRect();
    pointer.set(
      ((event.clientX - rect.left) / rect.width) * 2 - 1,
      -((event.clientY - rect.top) / rect.height) * 2 + 1,
    );
    raycaster.setFromCamera(pointer, camera);

    const [nearest] = raycaster.intersectObject(hive.root, true);
    if (!nearest) {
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

  /** Puts the frame tree back exactly where it came from, without animation. */
  function remountFrame(returning: HeldFrame): void {
    returning.comb.group.removeFromParent();
    returning.comb.dispose();
    returning.pivot.removeFromParent();
    returning.parent.add(returning.frame);
    returning.frame.position.copy(returning.originalPosition);
    returning.frame.quaternion.copy(returning.originalQuaternion);
  }

  function lift(picked: PickedFrame): boolean {
    const { frame, kind, number } = picked;
    if (held !== null || motion !== null || !canLift(kind)) {
      return false;
    }
    const parent = frame.parent;
    if (!parent) {
      return false;
    }

    const box = kind === 'super' ? dimensions.superBox : dimensions.broodBox;
    const frameDims = kind === 'super' ? dimensions.superFrame : dimensions.broodFrame;

    hive.root.updateWorldMatrix(true, true);

    const originalPosition = frame.position.clone();
    const originalQuaternion = frame.quaternion.clone();
    const halfFrame = millimetresToMetres(box.frameHeight) / 2;
    const slotCentreY = originalPosition.y + halfFrame;

    const pivot = new Group();
    pivot.name = kind === 'super' ? 'HeldSuperFrame' : 'HeldBroodFrame';
    hive.root.add(pivot);
    pivot.position.set(originalPosition.x, slotCentreY, originalPosition.z);
    pivot.attach(frame);

    const combCentreY = millimetresToMetres(
      (frameDims.bottomBarThickness + box.frameHeight - frameDims.topBarThickness) / 2,
    );
    const comb = kind === 'super' ? createSuperComb(number) : createComb(number);
    comb.group.position.y = combCentreY;
    frame.add(comb.group);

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

    held = {
      frame,
      parent,
      originalPosition,
      originalQuaternion,
      pivot,
      comb,
      slotCentreY,
      savedCameraPosition,
      savedTarget,
    };

    const timeline = gsap.timeline();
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
    timeline.eventCallback('onComplete', () => {
      if (motion === timeline) {
        motion = null;
      }
      // Offer the way back only once the frame has arrived, so the button
      // never ignores the first click during the lift.
      overlay.showAction(t('frame.putBack'), () => {
        putBack();
      });
    });
    motion = timeline;
    return true;
  }

  function putBack(): boolean {
    if (held === null || motion !== null) {
      return false;
    }
    const returning = held;
    overlay.hideAction();

    const startQuaternion = returning.pivot.quaternion.clone();
    const neutralQuaternion = new Quaternion();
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
        },
      },
      0,
    );
    timeline.to(
      returning.pivot.position,
      {
        y: returning.slotCentreY,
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

    options.requestRender();
  }

  function handleTap(event: PointerEvent): void {
    if (held !== null || motion !== null) {
      return;
    }
    const picked = pickTopBar(event);
    if (picked === null || !canLift(picked.kind)) {
      return;
    }
    lift(picked);
  }

  function onPointerDown(event: PointerEvent): void {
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
    if (pressPointerId === null || event.pointerId !== pressPointerId) {
      return;
    }

    const wasRotating = rotating;
    rotating = false;
    pressPointerId = null;

    if (wasRotating) {
      return;
    }
    const travelled = Math.hypot(event.clientX - pressX, event.clientY - pressY);
    if (travelled > TAP_TOLERANCE_PIXELS) {
      return;
    }
    handleTap(event);
  }

  function onPointerCancel(): void {
    pressPointerId = null;
    rotating = false;
  }

  domElement.addEventListener('pointerdown', onPointerDown);
  domElement.addEventListener('pointermove', onPointerMove);
  domElement.addEventListener('pointerup', onPointerUp);
  domElement.addEventListener('pointercancel', onPointerCancel);

  return {
    get isAnimating(): boolean {
      return motion !== null;
    },

    get isHeld(): boolean {
      return held !== null;
    },

    get focusPoint(): Vector3 | null {
      if (held === null) {
        return null;
      }
      return held.pivot.getWorldPosition(new Vector3());
    },

    dispose(): void {
      domElement.removeEventListener('pointerdown', onPointerDown);
      domElement.removeEventListener('pointermove', onPointerMove);
      domElement.removeEventListener('pointerup', onPointerUp);
      domElement.removeEventListener('pointercancel', onPointerCancel);
      motion?.kill();
      motion = null;
      rotating = false;
      pressPointerId = null;

      if (held !== null) {
        const returning = held;
        remountFrame(returning);
        camera.position.copy(returning.savedCameraPosition);
        controls.target.copy(returning.savedTarget);
        camera.lookAt(controls.target);
        controls.enabled = true;
        controls.update();
        overlay.hideAction();
        if (held === returning) {
          held = null;
        }
        options.requestRender();
      }
    },
  };
}
