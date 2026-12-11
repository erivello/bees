import { gsap } from 'gsap';
import type { Camera, Object3D } from 'three';
import { ScenePicker, isPartOf } from '../../core/pick';
import { TRAY_NODES } from '../../domain/model-contract';
import {
  createTrayState,
  toggleTray,
  trayOffset,
  trayTargetProgress,
  type TrayState,
} from '../../domain/tray';

const TAP_TOLERANCE_PIXELS = 8;
const SLIDE_DURATION_SECONDS = 0.6;

export interface SlidingTray {
  /** Whether the tray is currently sliding in or out. */
  readonly isAnimating: boolean;
  /** Removes the pointer listeners. */
  dispose(): void;
}

export interface SlidingTrayOptions {
  /** Whether taps should be handled, e.g. false while a frame is held. */
  canInteract?(): boolean;
  /**
   * Every scene root a tap ray can hit, so the tray is not picked through the
   * hive or the rack in front of it. Defaults to the hive root.
   */
  pickRoots?: readonly Object3D[];
}

/**
 * Pulls the tray out of the screened bottom board and pushes it back in with
 * clicks or taps. The tray is only picked when it is the nearest object under
 * the pointer, so it cannot be toggled through the hive above it. A pointer
 * press that turns into a drag is left to the orbit controls.
 */
export function createSlidingTray(
  root: Object3D,
  camera: Camera,
  domElement: HTMLElement,
  options: SlidingTrayOptions = {},
): SlidingTray {
  const trayNode = root.getObjectByName(TRAY_NODES.root);
  if (!trayNode) {
    throw new Error(`The hive has no "${TRAY_NODES.root}" node.`);
  }

  const tray: Object3D = trayNode;
  const closedPosition = tray.position.clone();
  const picker = new ScenePicker();
  const pickRoots = options.pickRoots ?? [root];

  let state: TrayState = createTrayState();
  let slide: gsap.core.Tween | null = null;
  let pressX = 0;
  let pressY = 0;
  let pressPointerId: number | null = null;

  function pickTray(event: PointerEvent): boolean {
    const nearest = picker.nearest(event, camera, domElement, pickRoots);
    return nearest !== null && isPartOf(nearest.object, tray);
  }

  function slideTo(targetState: TrayState): void {
    const offset = trayOffset(trayTargetProgress(targetState));

    const tween = gsap.to(tray.position, {
      x: closedPosition.x + offset.x,
      y: closedPosition.y + offset.y,
      z: closedPosition.z + offset.z,
      duration: SLIDE_DURATION_SECONDS,
      ease: 'sine.inOut',
      overwrite: true,
    });

    tween.eventCallback('onComplete', () => {
      if (slide === tween) {
        slide = null;
      }
    });
    slide = tween;
  }

  function handleTap(event: PointerEvent): void {
    if (options.canInteract?.() === false || !pickTray(event)) {
      return;
    }
    state = toggleTray(state);
    slideTo(state);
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
      return slide !== null;
    },

    dispose(): void {
      domElement.removeEventListener('pointerdown', onPointerDown);
      domElement.removeEventListener('pointerup', onPointerUp);
      domElement.removeEventListener('pointercancel', onPointerCancel);
      slide?.kill();
      slide = null;
    },
  };
}
