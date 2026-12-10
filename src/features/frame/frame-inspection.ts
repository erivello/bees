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
import { createComb, type CombMesh } from '../comb/comb';
import { dimensions, millimetresToMetres } from '../../domain/dimensions';
import { BROOD_FRAME_NODES } from '../../domain/model-contract';
import type { Overlay } from '../ui/overlay';
import type { LoadedHive } from '../hive/hive';

const LIFT_DURATION_SECONDS = 0.8;
const RETURN_DURATION_SECONDS = 0.8;
const TAP_TOLERANCE_PIXELS = 8;
const DRAG_RADIANS_PER_PIXEL = 0.008;
const FRAME_NAME_PREFIX = 'BroodFrame_';
const HORIZONTAL_AXIS = new Vector3(0, 1, 0);
const VERTICAL_AXIS = new Vector3(1, 0, 0);

export interface FrameInspectionOptions {
  readonly hive: LoadedHive;
  readonly camera: PerspectiveCamera;
  readonly controls: OrbitControls;
  readonly domElement: HTMLElement;
  readonly overlay: Overlay;
  /** Whether the brood frames can be pulled out yet (super and excluder off). */
  canLift(): boolean;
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

function frameNumberFrom(object: Object3D): number | null {
  let current: Object3D | null = object;
  while (current) {
    const value = current.userData.frameNumber;
    if (typeof value === 'number') {
      return value;
    }
    current = current.parent;
  }
  return null;
}

function isTopBarHit(object: Object3D, frame: Object3D): boolean {
  let current: Object3D | null = object;
  while (current && current !== frame) {
    if (current.name === BROOD_FRAME_NODES.topBar) {
      return true;
    }
    current = current.parent;
  }
  return false;
}

/** The thin slice of the frame's jaw that shows the comb up close. */
export function createFrameInspection(options: FrameInspectionOptions): FrameInspection {
  const { hive, camera, controls, domElement, overlay } = options;
  const raycaster = new Raycaster();
  const pointer = new Vector2();
  const rotation = new Quaternion();

  const frameHeight = millimetresToMetres(dimensions.broodBox.frameHeight);
  const halfFrame = frameHeight / 2;
  const combCentreY = millimetresToMetres(
    (dimensions.broodFrame.bottomBarThickness +
      dimensions.broodBox.frameHeight -
      dimensions.broodFrame.topBarThickness) /
      2,
  );
  const liftHeight = millimetresToMetres(dimensions.inspection.liftHeight);
  const closeUpDistance = millimetresToMetres(dimensions.inspection.closeUpDistance);

  let held: HeldFrame | null = null;
  let motion: gsap.core.Timeline | null = null;
  let pressPointerId: number | null = null;
  let pressX = 0;
  let pressY = 0;
  let rotating = false;
  let lastX = 0;
  let lastY = 0;

  function pickTopBar(event: PointerEvent): Object3D | null {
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

    const frameNumber = frameNumberFrom(nearest.object);
    if (frameNumber === null) {
      return null;
    }

    const frame = hive.root.getObjectByName(`${FRAME_NAME_PREFIX}${frameNumber}`);
    if (!frame || !isTopBarHit(nearest.object, frame)) {
      return null;
    }
    return frame;
  }

  function lift(frame: Object3D, frameNumber: number): boolean {
    if (held !== null || motion !== null || !options.canLift()) {
      return false;
    }
    const parent = frame.parent;
    if (!parent) {
      return false;
    }

    hive.root.updateWorldMatrix(true, true);

    const originalPosition = frame.position.clone();
    const originalQuaternion = frame.quaternion.clone();
    const slotCentreY = originalPosition.y + halfFrame;

    const pivot = new Group();
    pivot.name = 'HeldBroodFrame';
    hive.root.add(pivot);
    pivot.position.set(originalPosition.x, slotCentreY, originalPosition.z);
    pivot.attach(frame);

    const comb = createComb(frameNumber);
    comb.group.position.y = combCentreY;
    frame.add(comb.group);

    const savedCameraPosition = camera.position.clone();
    const savedTarget = controls.target.clone();
    controls.enabled = false;

    const focus = pivot.position.clone();
    focus.y += liftHeight;
    const cameraEnd = focus
      .clone()
      .add(new Vector3(closeUpDistance, closeUpDistance * 0.08, closeUpDistance * 0.12));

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

    overlay.showAction(t('frame.putBack'), () => {
      putBack();
    });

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
      controls.update();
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

    const timeline = gsap.timeline();
    timeline.to(
      returning.pivot.position,
      { y: returning.slotCentreY, duration: RETURN_DURATION_SECONDS, ease: 'sine.inOut' },
      0,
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
      0,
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
      0,
    );
    timeline.eventCallback('onComplete', () => {
      returning.comb.group.removeFromParent();
      returning.comb.dispose();
      returning.pivot.removeFromParent();

      returning.parent.add(returning.frame);
      returning.frame.position.copy(returning.originalPosition);
      returning.frame.quaternion.copy(returning.originalQuaternion);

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
    rotation.setFromAxisAngle(VERTICAL_AXIS, deltaY * DRAG_RADIANS_PER_PIXEL);
    held.pivot.quaternion.premultiply(rotation);
    rotation.setFromAxisAngle(HORIZONTAL_AXIS, deltaX * DRAG_RADIANS_PER_PIXEL);
    held.pivot.quaternion.premultiply(rotation);
    options.requestRender();
  }

  function handleTap(event: PointerEvent): void {
    if (held !== null || motion !== null || !options.canLift()) {
      return;
    }
    const frame = pickTopBar(event);
    if (frame === null) {
      return;
    }
    const frameNumber = frameNumberFrom(frame);
    if (frameNumber !== null) {
      lift(frame, frameNumber);
    }
  }

  function onPointerDown(event: PointerEvent): void {
    if (!event.isPrimary || event.button !== 0) {
      pressPointerId = null;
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
      const centre = held.pivot.getWorldPosition(new Vector3());
      return centre;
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
    },
  };
}
