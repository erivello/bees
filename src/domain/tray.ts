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

/**
 * Tray offset from its pushed-in position, in metres, at the given slide
 * progress. The tray pulls straight out through the back of the bottom board.
 */
export function trayOffset(progress: number, dimensionsInUse: HiveDimensions = dimensions): Point3 {
  const distance = millimetresToMetres(dimensionsInUse.bottomBoard.traySlideDistance);
  return { x: 0, y: 0, z: -distance * clamp01(progress) };
}
