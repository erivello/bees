import { beeLength, type BeeDimensions, type HiveDimensions } from './dimensions';

/** The kinds of bee standing on a comb (SPEC §5.1). */
export const BEE_TYPES = ['worker', 'drone', 'queen'] as const;
export type BeeType = (typeof BEE_TYPES)[number];

/** Points along the body, as fractions of its half length, that rest on the comb. */
export const BODY_POINTS = [-0.6, 0, 0.6] as const;

/** The room one kind of bee takes on the comb, in millimetres. */
export interface BodySize {
  readonly halfLength: number;
  readonly halfWidth: number;
  /** Farther apart than the sum of these, no two points along the bodies can touch. */
  readonly touch: number;
  /** From the centre to the farthest foot or end of the body, in any heading. */
  readonly reach: number;
}

export function bodySizes(dimensionsInUse: HiveDimensions): Record<BeeType, BodySize> {
  const size = (bee: BeeDimensions): BodySize => ({
    halfLength: beeLength(bee) / 2,
    halfWidth: bee.abdomenWidth / 2,
    touch: (Math.max(...BODY_POINTS) * beeLength(bee) + bee.abdomenWidth) / 2,
    reach: (beeLength(bee) + bee.legSpan) / 2,
  });
  return {
    worker: size(dimensionsInUse.workerBee),
    drone: size(dimensionsInUse.droneBee),
    queen: size(dimensionsInUse.queenBee),
  };
}

/** A body on the comb plane, in millimetres, with the direction it faces. */
export interface Body {
  readonly size: BodySize;
  readonly x: number;
  readonly y: number;
  readonly alongX: number;
  readonly alongY: number;
}

/** `heading` turns from facing right (0) towards facing down, like a placement's. */
export function bodyAt(size: BodySize, x: number, y: number, heading: number): Body {
  return { size, x, y, alongX: Math.cos(heading), alongY: -Math.sin(heading) };
}

/** How deep two bodies stand inside each other, in millimetres; 0 when apart. */
export function overlap(one: Body, other: Body): number {
  const width = one.size.halfWidth + other.size.halfWidth;
  let depth = 0;
  for (const a of BODY_POINTS) {
    for (const b of BODY_POINTS) {
      const reach = a * one.size.halfLength;
      const otherReach = b * other.size.halfLength;
      const x = one.x - other.x + one.alongX * reach - other.alongX * otherReach;
      const y = one.y - other.y + one.alongY * reach - other.alongY * otherReach;
      const squared = x * x + y * y;
      if (squared < width * width) {
        depth += width - Math.sqrt(squared);
      }
    }
  }
  return depth;
}
