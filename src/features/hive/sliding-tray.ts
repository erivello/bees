import { Raycaster, Vector2, type Camera, type Object3D } from 'three';
import { TRAY_NODES } from '../../domain/model-contract';
import {
  createTrayState,
  slideProgress,
  toggleTray,
  trayOffset,
  trayTargetProgress,
  type TrayState,
} from '../../domain/tray';

const TAP_TOLERANCE_PIXELS = 8;
const SLIDE_DURATION_SECONDS = 0.6;

export interface SlidingTray {
  /** Advances any running slide animation. */
  update(deltaSeconds: number): void;
  /** Removes the pointer listeners. */
  dispose(): void;
}

function isPartOf(object: Object3D, ancestor: Object3D): boolean {
  let current: Object3D | null = object;
  while (current) {
    if (current === ancestor) {
      return true;
    }
    current = current.parent;
  }
  return false;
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
): SlidingTray {
  const trayNode = root.getObjectByName(TRAY_NODES.root);
  if (!trayNode) {
    throw new Error(`The hive has no "${TRAY_NODES.root}" node.`);
  }

  const tray: Object3D = trayNode;
  const closedPosition = tray.position.clone();
  const raycaster = new Raycaster();
  const pointer = new Vector2();

  let state: TrayState = createTrayState();
  let progress = 0;
  let animation = { from: 0, to: 0, elapsed: 0 };
  let pressX = 0;
  let pressY = 0;
  let pressPointerId: number | null = null;

  function pickTray(event: PointerEvent): boolean {
    const rect = domElement.getBoundingClientRect();
    pointer.set(
      ((event.clientX - rect.left) / rect.width) * 2 - 1,
      -((event.clientY - rect.top) / rect.height) * 2 + 1,
    );
    raycaster.setFromCamera(pointer, camera);

    const [nearest] = raycaster.intersectObject(root, true);
    return nearest !== undefined && isPartOf(nearest.object, tray);
  }

  function handleTap(event: PointerEvent): void {
    if (!pickTray(event)) {
      return;
    }
    state = toggleTray(state);
    animation = { from: progress, to: trayTargetProgress(state), elapsed: 0 };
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
    update(deltaSeconds: number): void {
      if (progress === animation.to) {
        return;
      }

      animation.elapsed += deltaSeconds;
      progress = slideProgress(
        animation.from,
        animation.to,
        animation.elapsed,
        SLIDE_DURATION_SECONDS,
      );

      const offset = trayOffset(progress);
      tray.position.set(
        closedPosition.x + offset.x,
        closedPosition.y + offset.y,
        closedPosition.z + offset.z,
      );

      if (animation.elapsed >= SLIDE_DURATION_SECONDS) {
        progress = animation.to;
      }
    },

    dispose(): void {
      domElement.removeEventListener('pointerdown', onPointerDown);
      domElement.removeEventListener('pointerup', onPointerUp);
      domElement.removeEventListener('pointercancel', onPointerCancel);
    },
  };
}
