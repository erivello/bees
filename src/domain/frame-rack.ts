import type { FrameKind } from './comb';
import {
  dimensions,
  millimetresToMetres,
  type HiveDimensions,
  type Point3,
  type Size3,
} from './dimensions';
import { hiveExternalSize } from './hive';

/**
 * The frame rack holds every frame of both boxes (PRD #50, R11). It stands on
 * the right of the hive looking at the entrance, so its length runs left to
 * right and its slots line up front to back. Its measures are starting values
 * in `shared/dimensions.json` (ADR 0003).
 */

/** How many frames the rack can hold: every brood and super frame. */
export function frameRackSlotCount(dimensionsInUse: HiveDimensions = dimensions): number {
  return dimensionsInUse.broodBox.frameCount + dimensionsInUse.superBox.frameCount;
}

/** Distance of each slot from the rack centre along its depth, in millimetres. */
export function frameRackSlotOffsets(dimensionsInUse: HiveDimensions = dimensions): number[] {
  const count = frameRackSlotCount(dimensionsInUse);
  const spacing = dimensionsInUse.frameRack.slotSpacing;
  const first = -((count - 1) * spacing) / 2;
  return Array.from({ length: count }, (_, index) => first + index * spacing);
}

/** Centre of the two rails the frame lugs rest on, from the rack centre, in millimetres. */
function railCentre(dimensionsInUse: HiveDimensions): number {
  const { broodBox, broodFrame } = dimensionsInUse;
  return broodBox.topBarLength / 2 - broodFrame.lugLength / 2;
}

/**
 * Overall footprint of the rack in millimetres: `length` along X, `width`
 * front to back along Z and `height` up to the top of the rails.
 */
export function frameRackExternalSize(dimensionsInUse: HiveDimensions = dimensions): Size3 {
  const { frameRack } = dimensionsInUse;
  const centre = railCentre(dimensionsInUse);
  const halfLength = centre + Math.max(frameRack.railWidth, frameRack.legWidth) / 2;
  const slotSpan = (frameRackSlotCount(dimensionsInUse) - 1) * frameRack.slotSpacing;

  return {
    length: 2 * halfLength,
    width: slotSpan + 2 * frameRack.endMargin,
    height: frameRack.railHeight,
  };
}

/**
 * Where the rack stands relative to the hive, in metres. It sits on the ground
 * on the right of the hive (positive X, looking at the entrance), clear of it
 * by `clearance` and centred front to back.
 */
export function frameRackPlacement(dimensionsInUse: HiveDimensions = dimensions): Point3 {
  const hive = hiveExternalSize(dimensionsInUse);
  const rack = frameRackExternalSize(dimensionsInUse);

  return {
    x: millimetresToMetres(hive.length / 2 + dimensionsInUse.frameRack.clearance + rack.length / 2),
    y: 0,
    z: 0,
  };
}

/**
 * Position of a frame's base origin in rack space, in metres, when it hangs in
 * the given slot: centred between the rails so both lugs rest on them, with
 * the top bar at the rail top.
 */
export function frameRackSlotPosition(
  kind: FrameKind,
  slot: number,
  dimensionsInUse: HiveDimensions = dimensions,
): Point3 {
  const offsets = frameRackSlotOffsets(dimensionsInUse);
  const offset = offsets[slot];
  if (offset === undefined) {
    throw new Error(`The frame rack has no slot ${slot}.`);
  }

  const box = kind === 'super' ? dimensionsInUse.superBox : dimensionsInUse.broodBox;
  const frame = kind === 'super' ? dimensionsInUse.superFrame : dimensionsInUse.broodFrame;
  const originY = dimensionsInUse.frameRack.railHeight - (box.frameHeight - frame.lugThickness);

  return {
    x: 0,
    y: millimetresToMetres(originY),
    z: millimetresToMetres(offset),
  };
}

/** The lowest free rack slot, or null when every slot is taken. */
export function nextFreeFrameRackSlot(
  occupied: ReadonlySet<number>,
  dimensionsInUse: HiveDimensions = dimensions,
): number | null {
  const count = frameRackSlotCount(dimensionsInUse);
  for (let slot = 0; slot < count; slot += 1) {
    if (!occupied.has(slot)) {
      return slot;
    }
  }
  return null;
}
