import { describe, expect, it } from 'vitest';
import { dimensions, millimetresToMetres } from './dimensions';
import { createTrayState, slideProgress, toggleTray, trayOffset, trayTargetProgress } from './tray';

describe('sliding tray', () => {
  it('starts closed and toggles open and closed', () => {
    const closed = createTrayState();

    expect(closed).toBe('closed');
    expect(trayTargetProgress(closed)).toBe(0);

    const open = toggleTray(closed);
    expect(open).toBe('open');
    expect(trayTargetProgress(open)).toBe(1);
    expect(toggleTray(open)).toBe('closed');
  });

  it('keeps the tray at its pushed-in position when closed', () => {
    const offset = trayOffset(0);

    expect(offset.x).toBe(0);
    expect(offset.y).toBe(0);
    expect(offset.z).toBeCloseTo(0, 9);
  });

  it('pulls the tray straight out behind the bottom board', () => {
    const distance = millimetresToMetres(dimensions.bottomBoard.traySlideDistance);

    expect(trayOffset(1)).toEqual({ x: 0, y: 0, z: -distance });
    expect(trayOffset(0.5).z).toBeCloseTo(-distance / 2, 9);
    expect(trayOffset(2).z).toBeCloseTo(-distance, 9);
    expect(trayOffset(-1).z).toBeCloseTo(0, 9);
  });

  it('eases from the start to the end and clamps once the duration is over', () => {
    const duration = 0.6;

    expect(slideProgress(0, 1, 0, duration)).toBe(0);
    expect(slideProgress(0, 1, duration / 2, duration)).toBeCloseTo(0.5, 9);
    expect(slideProgress(0, 1, duration, duration)).toBe(1);
    expect(slideProgress(0, 1, duration * 2, duration)).toBe(1);
    expect(slideProgress(1, 0, 0, duration)).toBe(1);
  });

  it('starts and ends a reversed slide from the current position', () => {
    expect(slideProgress(0.4, 0, 0, 0.6)).toBeCloseTo(0.4, 9);
    expect(slideProgress(0.4, 0, 0.6, 0.6)).toBe(0);
  });
});
