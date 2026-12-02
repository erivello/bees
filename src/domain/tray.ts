import { dimensions, millimetresToMetres, type HiveDimensions, type Point3 } from './dimensions';

/** Whether the tray is pushed into the screened bottom board or pulled out. */
export type TrayState = 'closed' | 'open';

/** The tray starts pushed into the bottom board. */
export function createTrayState(): TrayState {
  return 'closed';
}

/** Pull the tray out when it is in, push it back when it is out. */
export function toggleTray(state: TrayState): TrayState {
  return state === 'closed' ? 'open' : 'closed';
}

/** Slide fraction the tray is heading to: 0 closed, 1 fully out. */
export function trayTargetProgress(state: TrayState): number {
  return state === 'open' ? 1 : 0;
}

function clamp01(value: number): number {
  return Math.min(Math.max(value, 0), 1);
}

/** Smoothstep easing, so the tray starts and stops gently. */
function easeSlide(progress: number): number {
  const clamped = clamp01(progress);
  return clamped * clamped * (3 - 2 * clamped);
}

/**
 * Eased fraction of a slide between `from` and `to`, given the time elapsed in
 * seconds. Reversing mid-way keeps the motion continuous.
 */
export function slideProgress(
  from: number,
  to: number,
  elapsedSeconds: number,
  durationSeconds: number,
): number {
  const fraction = durationSeconds > 0 ? easeSlide(elapsedSeconds / durationSeconds) : 1;
  return from + (to - from) * fraction;
}

/**
 * Tray offset from its pushed-in position, in metres, at the given slide
 * progress. The tray pulls straight out through the back of the bottom board.
 */
export function trayOffset(progress: number, dimensionsInUse: HiveDimensions = dimensions): Point3 {
  const distance = millimetresToMetres(dimensionsInUse.bottomBoard.traySlideDistance);
  return { x: 0, y: 0, z: -distance * clamp01(progress) };
}
