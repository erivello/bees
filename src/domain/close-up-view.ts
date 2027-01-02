import type { Point3 } from './dimensions';

/** Closest and farthest the close-up camera gets, as a multiple of its default distance. */
export const ZOOM_MIN_SCALE = 0.4;
export const ZOOM_MAX_SCALE = 2.2;

/**
 * Below this cosine between a ray and the frame's normal the frame is seen
 * almost edge-on: a pixel covers a long stretch of comb, so following it
 * exactly would throw the view from one end of the frame to the other.
 */
const MIN_FACING = 0.2;

/** A point of the frame's middle plane, in metres from the frame's centre. */
export interface FramePoint {
  /** Up along the frame. */
  readonly y: number;
  /** Along the top bar. */
  readonly z: number;
}

/** What the close-up camera looks at, and the distance the user chose. */
export interface CloseUpView {
  /** The point of the frame in the middle of the view. */
  readonly centre: FramePoint;
  /** Multiplier of the default camera distance. */
  readonly zoom: number;
}

/** The size of the frame the view must stay on, in metres. */
export interface FrameExtent {
  readonly halfHeight: number;
  readonly halfWidth: number;
  /** From the middle plane to the cell openings, where the viewer points. */
  readonly faceDepth: number;
  /** Half the size of the box around the frame the camera must stay out of. */
  readonly keepOut: Point3;
}

/**
 * One step of a pan, a zoom or both. Vectors are in the frame's own axes, with
 * `x` along its normal, so the frame's rotation is already in them.
 */
export interface CloseUpMove {
  /** From the centre of the view to the camera, at zoom 1. */
  readonly cameraOffset: Point3;
  /** Ray through the pointer before the step; any length. */
  readonly from: Point3;
  /** Ray through the pointer after the step; any length. */
  readonly to: Point3;
  /** The zoom asked for, before its limits. */
  readonly zoom: number;
}

function clamp(value: number, limit: number): number {
  return Math.min(limit, Math.max(-limit, value));
}

export function clampZoom(zoom: number): number {
  return Math.min(ZOOM_MAX_SCALE, Math.max(ZOOM_MIN_SCALE, zoom));
}

/**
 * How far the camera stands from the centre of the view, as a multiple of
 * `offset` (the camera offset at zoom 1, in the frame's axes). It is the zoom,
 * unless that would put the camera inside the frame: seen almost edge-on, the
 * frame reaches from the centre of the view towards the camera, which then
 * backs out along its own line of sight to the edge of the keep-out box.
 */
export function cameraScale(view: CloseUpView, offset: Point3, extent: FrameExtent): number {
  const { centre, zoom } = view;
  const { keepOut } = extent;
  const exit = (position: number, direction: number, limit: number): number =>
    direction === 0 ? Infinity : (limit - Math.sign(direction) * position) / Math.abs(direction);
  return Math.max(
    zoom,
    Math.min(
      exit(0, offset.x, keepOut.x),
      exit(centre.y, offset.y, keepOut.y),
      exit(centre.z, offset.z, keepOut.z),
    ),
  );
}

/**
 * Moves the close-up view so the point of the comb under the pointer before the
 * step is under it after the step too (SPEC §6.3). The centre never leaves the
 * frame: because it is a point of the frame itself, that holds however the
 * frame is then turned.
 */
export function moveCloseUp(
  view: CloseUpView,
  move: CloseUpMove,
  extent: FrameExtent,
): CloseUpView {
  const { cameraOffset: offset, from, to } = move;
  const zoom = clampZoom(move.zoom);
  const scale = cameraScale(view, offset, extent);
  const nextScale = cameraScale({ centre: view.centre, zoom }, offset, extent);
  const distance = Math.hypot(offset.x, offset.y, offset.z);
  const side = Math.sign(offset.x);

  // How far along each ray the grabbed point lies.
  let fromReach: number;
  let toReach: number;
  const facesFrame = (ray: Point3): boolean =>
    (-side * ray.x) / Math.hypot(ray.x, ray.y, ray.z) >= MIN_FACING;
  if (Math.abs(offset.x) / distance >= MIN_FACING && facesFrame(from) && facesFrame(to)) {
    const surface = side * extent.faceDepth;
    fromReach = (surface - offset.x * scale) / from.x;
    toReach = (surface - offset.x * nextScale) / to.x;
  } else {
    // Almost edge-on: grab the plane facing the camera instead, and keep only
    // the part of the movement that runs along the frame.
    const depth = (ray: Point3): number =>
      -(ray.x * offset.x + ray.y * offset.y + ray.z * offset.z) / distance;
    fromReach = (distance * scale) / depth(from);
    toReach = (distance * nextScale) / depth(to);
  }

  const moved = (axis: 'y' | 'z'): number =>
    view.centre[axis] +
    offset[axis] * (scale - nextScale) +
    from[axis] * fromReach -
    to[axis] * toReach;
  return {
    centre: { y: clamp(moved('y'), extent.halfHeight), z: clamp(moved('z'), extent.halfWidth) },
    zoom,
  };
}
