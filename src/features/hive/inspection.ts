import { Raycaster, Vector2, Vector3, type Camera, type Object3D } from 'three';
import { dimensions, millimetresToMetres } from '../../domain/dimensions';
import {
  canRemove,
  canReturn,
  createHiveOpeningState,
  isRemoved,
  removeComponent,
  restingPositions,
  returnComponent,
  type RemovableComponent,
} from '../../domain/hive-opening';
import type { LoadedHive } from './hive';

const MOVE_DURATION_SECONDS = 0.6;
const TAP_TOLERANCE_PIXELS = 8;

export interface HiveInspection {
  /** Advances any running open/close animation. */
  update(deltaSeconds: number): void;
  /** Removes the pointer listeners. */
  dispose(): void;
}

interface Motion {
  component: RemovableComponent;
  from: Vector3;
  to: Vector3;
  elapsed: number;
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
): HiveInspection {
  const raycaster = new Raycaster();
  const pointer = new Vector2();
  const resting = restingPositions();
  const liftHeight = millimetresToMetres(dimensions.inspection.liftHeight);

  const restOffsets = {} as Record<RemovableComponent, Vector3>;
  for (const component of Object.keys(hive.removable) as RemovableComponent[]) {
    const installed = hive.installed[component];
    const rest = resting[component];
    restOffsets[component] = new Vector3(
      rest.x - installed.x,
      rest.y - installed.y,
      rest.z - installed.z,
    );
  }

  let state = createHiveOpeningState();
  let motion: Motion | null = null;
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

  function pick(event: PointerEvent): RemovableComponent | null {
    const rect = domElement.getBoundingClientRect();
    pointer.set(
      ((event.clientX - rect.left) / rect.width) * 2 - 1,
      -((event.clientY - rect.top) / rect.height) * 2 + 1,
    );
    raycaster.setFromCamera(pointer, camera);

    const [nearest] = raycaster.intersectObject(hive.root, true);
    return nearest ? componentFrom(nearest.object) : null;
  }

  function startMotion(component: RemovableComponent, to: Vector3): void {
    motion = {
      component,
      from: hive.removable[component].position.clone(),
      to,
      elapsed: 0,
    };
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
      startMotion(component, new Vector3(0, 0, 0));
      state = returnComponent(state, component);
      return;
    }

    if (!canRemove(state, component)) {
      return;
    }
    startMotion(component, restOffsets[component].clone());
    state = removeComponent(state, component);
  }

  function onPointerDown(event: PointerEvent): void {
    if (!event.isPrimary) {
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
      if (!motion) {
        return;
      }

      motion.elapsed += deltaSeconds;
      const progress = Math.min(motion.elapsed / MOVE_DURATION_SECONDS, 1);
      const eased = progress * progress * (3 - 2 * progress);
      const group = hive.removable[motion.component];

      group.position.lerpVectors(motion.from, motion.to, eased);
      group.position.y += Math.sin(Math.PI * progress) * liftHeight;

      if (progress >= 1) {
        group.position.copy(motion.to);
        motion = null;
      }
    },

    dispose(): void {
      domElement.removeEventListener('pointerdown', onPointerDown);
      domElement.removeEventListener('pointerup', onPointerUp);
      domElement.removeEventListener('pointercancel', onPointerCancel);
    },
  };
}
