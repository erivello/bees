import { t } from '../../core/i18n';

export interface DebugOverlay {
  /** Records a frame that was actually drawn, at the given timestamp in milliseconds. */
  frame(timestampMs: number): void;
}

/** How often the overlay rewrites its text, to avoid layout work on every frame. */
const UPDATE_INTERVAL_MS = 250;

/** Gaps longer than this are idle pauses, not slow frames, so they are ignored. */
const MAX_FRAME_GAP_MS = 1000;

/** Whether the URL asks for the debug overlay with `?debug` or `?debug=1`. */
export function isDebugEnabled(search: string): boolean {
  const value = new URLSearchParams(search).get('debug');
  if (value === null) {
    return false;
  }
  const normalised = value.toLowerCase();
  return normalised !== '0' && normalised !== 'false';
}

/**
 * Small FPS and frame-time readout for performance measurements. It only
 * updates when a frame is drawn, so its counters stand still while the scene is
 * idle: a quick visual check that render on demand works.
 */
export function createDebugOverlay(root: HTMLElement): DebugOverlay {
  const element = document.createElement('div');
  element.className = 'debug-overlay';
  element.setAttribute('aria-hidden', 'true');
  root.append(element);

  let lastTimestamp: number | null = null;
  let lastUpdate = 0;
  let frameTimeMs: number | null = null;
  let frameCount = 0;

  function renderText(): void {
    const fps = frameTimeMs === null ? 0 : Math.round(1000 / frameTimeMs);
    const time = frameTimeMs === null ? '—' : frameTimeMs.toFixed(1);
    element.textContent = `${t('debug.fps')}: ${fps} · ${t('debug.frameTime')}: ${time} ${t(
      'debug.milliseconds',
    )} · ${t('debug.frames')}: ${frameCount}`;
  }

  return {
    frame(timestampMs: number): void {
      frameCount += 1;

      if (lastTimestamp !== null) {
        const delta = timestampMs - lastTimestamp;
        if (delta > 0 && delta <= MAX_FRAME_GAP_MS) {
          frameTimeMs = frameTimeMs === null ? delta : frameTimeMs * 0.9 + delta * 0.1;
        }
      }
      lastTimestamp = timestampMs;

      if (frameCount === 1 || timestampMs - lastUpdate >= UPDATE_INTERVAL_MS) {
        lastUpdate = timestampMs;
        renderText();
      }
    },
  };
}
