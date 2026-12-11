import type { FrameKind } from './comb';
import {
  boxExternalSize,
  dimensions,
  millimetresToMetres,
  type HiveDimensions,
  type Point3,
  type Size3,
} from './dimensions';
import { hiveExternalSize } from './hive';

/** Components the beekeeper takes off the hive, from the top down. */
export type RemovableComponent = 'roof' | 'innerCover' | 'super' | 'queenExcluder';

/**
 * Inspection order of the removable components, top first. Each component can
 * only come off once everything above it is already off, and it can only go
 * back on once everything below it is already back on.
 */
export const REMOVAL_ORDER: readonly RemovableComponent[] = [
  'roof',
  'innerCover',
  'super',
  'queenExcluder',
];

/** Which components have been taken off, in the order they were removed. */
export interface HiveOpeningState {
  readonly removed: readonly RemovableComponent[];
}

/** The closed hive: nothing has been taken off. */
export function createHiveOpeningState(): HiveOpeningState {
  return { removed: [] };
}

/** Whether a component is currently set down beside the hive. */
export function isRemoved(state: HiveOpeningState, component: RemovableComponent): boolean {
  return state.removed.includes(component);
}

/** The topmost component still on the hive, or null when the hive is fully open. */
export function nextToRemove(state: HiveOpeningState): RemovableComponent | null {
  for (const component of REMOVAL_ORDER) {
    if (!isRemoved(state, component)) {
      return component;
    }
  }
  return null;
}

/** The last component taken off, which is the next one that can go back on. */
export function nextToReturn(state: HiveOpeningState): RemovableComponent | null {
  return state.removed[state.removed.length - 1] ?? null;
}

/**
 * The component the depth of field focuses on: the one lifted most recently,
 * while it is held or resting. Null when nothing has been taken off, which
 * switches the effect off (SPEC §12.1). For this phase it equals
 * `nextToReturn`; phase 2 will point it at the frame in hand.
 */
export function focusComponent(state: HiveOpeningState): RemovableComponent | null {
  return nextToReturn(state);
}

/** Where a removable component's centre is in hive space, in metres. */
export function removableComponentCentre(
  component: RemovableComponent,
  installed: Point3,
  offset: Point3 = { x: 0, y: 0, z: 0 },
  dimensionsInUse: HiveDimensions = dimensions,
): Point3 {
  const { height } = removableComponentSizes(dimensionsInUse)[component];
  return {
    x: installed.x + offset.x,
    y: installed.y + offset.y + millimetresToMetres(height) / 2,
    z: installed.z + offset.z,
  };
}

/** Whether the component may be taken off now: nothing is resting on top of it. */
export function canRemove(state: HiveOpeningState, component: RemovableComponent): boolean {
  return nextToRemove(state) === component;
}

/** Whether the component may go back on now: everything removed after it is back. */
export function canReturn(state: HiveOpeningState, component: RemovableComponent): boolean {
  return nextToReturn(state) === component;
}

/**
 * The box whose frames must be back in place before a component can go on it
 * (PRD #50, R13). A component goes back on the box below it: the queen excluder
 * and the super go on the brood box, the inner cover on the super box. The roof
 * rests on the inner cover, not on a box of frames, so frames never block it.
 *
 * The super is not paired with its own frames: it can go back on the hive empty
 * and then take its frames from the rack, whereas a super stopped by its own
 * frames could never accept them while it lies on the ground.
 */
export const COMPONENT_FRAME_BOX: Readonly<Partial<Record<RemovableComponent, FrameKind>>> = {
  queenExcluder: 'brood',
  super: 'brood',
  innerCover: 'super',
};

/** The box whose frames block a component's return, or null when none do. */
export function componentFrameBox(component: RemovableComponent): FrameKind | null {
  return COMPONENT_FRAME_BOX[component] ?? null;
}

/**
 * Whether a component is blocked because a frame of its box is out, in hand or
 * on the rack. A component cannot be put back on a box while any frame of that
 * box is out (PRD #50, R13.a); once the frames are back it goes on as before.
 */
export function isReturnBlockedByFrames(
  component: RemovableComponent,
  framesOut: ReadonlySet<FrameKind>,
): boolean {
  const box = componentFrameBox(component);
  return box !== null && framesOut.has(box);
}

/** Take a component off. Throws when something above it is still in place. */
export function removeComponent(
  state: HiveOpeningState,
  component: RemovableComponent,
): HiveOpeningState {
  if (!canRemove(state, component)) {
    throw new Error(`Cannot remove "${component}" before the components on top of it.`);
  }
  return { removed: [...state.removed, component] };
}

/** Put a component back. Throws when the hive must close in a different order. */
export function returnComponent(
  state: HiveOpeningState,
  component: RemovableComponent,
): HiveOpeningState {
  if (!canReturn(state, component)) {
    throw new Error(`Cannot return "${component}" out of inspection order.`);
  }
  return { removed: state.removed.slice(0, -1) };
}

/** Whether every removable component is back in place. */
export function isHiveClosed(state: HiveOpeningState): boolean {
  return state.removed.length === 0;
}

/** Whether every removable component is off, so the brood frames are reachable. */
export function isHiveFullyOpen(state: HiveOpeningState): boolean {
  return nextToRemove(state) === null;
}

/**
 * Whether frames can be pulled out of a box: the box must still be in place on
 * the hive (PRD #50, R8). Super frames need the inner cover off with the super
 * on; brood frames need the super and queen excluder off too. A box set down on
 * the ground keeps its frames.
 */
export function canExtractFrames(state: HiveOpeningState, kind: FrameKind): boolean {
  if (kind === 'super') {
    return isRemoved(state, 'innerCover') && !isRemoved(state, 'super');
  }
  return isHiveFullyOpen(state);
}

/** Overall size of every removable component, in millimetres. */
export function removableComponentSizes(
  dimensionsInUse: HiveDimensions = dimensions,
): Record<RemovableComponent, Size3> {
  const { roof, innerCover, superBox, queenExcluder } = dimensionsInUse;
  const superSize = boxExternalSize(superBox);

  return {
    roof: { length: roof.length, width: roof.width, height: roof.height },
    innerCover: {
      length: innerCover.length,
      width: innerCover.width,
      height: innerCover.height,
    },
    super: superSize,
    queenExcluder: {
      length: queenExcluder.length,
      width: queenExcluder.width,
      height: queenExcluder.thickness,
    },
  };
}

/**
 * Where every removed component rests beside the hive, relative to the bottom
 * board, in metres. The components lie on the ground in a row to the left of
 * the hive, in inspection order, with the gaps from dimensions.json.
 */
export function restingPositions(
  dimensionsInUse: HiveDimensions = dimensions,
): Record<RemovableComponent, Point3> {
  const sizes = removableComponentSizes(dimensionsInUse);
  const { restClearance, restSpacing } = dimensionsInUse.inspection;

  const halfHiveLength = hiveExternalSize(dimensionsInUse).length / 2;
  const halfRestLength = Math.max(...REMOVAL_ORDER.map((component) => sizes[component].length)) / 2;
  const x = -millimetresToMetres(halfHiveLength + restClearance + halfRestLength);

  const totalWidth = REMOVAL_ORDER.reduce(
    (sum, component, index) => sum + sizes[component].width + (index === 0 ? 0 : restSpacing),
    0,
  );

  const positions = {} as Record<RemovableComponent, Point3>;
  let cursor = -totalWidth / 2;

  for (const component of REMOVAL_ORDER) {
    const { width } = sizes[component];
    positions[component] = {
      x,
      y: 0,
      z: millimetresToMetres(cursor + width / 2),
    };
    cursor += width + restSpacing;
  }

  return positions;
}
