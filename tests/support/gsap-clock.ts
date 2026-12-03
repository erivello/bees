import { gsap } from 'gsap';

// Unit tests drive scene animations by seeking GSAP's global timeline instead
// of advancing a custom clock (ADR 0008). Unhook the default ticker so only the
// test controls time. This module-level change is safe because Vitest isolates
// each test file by default (vitest.config.ts does not disable isolation).
gsap.ticker.remove(gsap.updateRoot);

/** Clears every tween and rewinds GSAP's global timeline to the start. */
export function resetAnimationTime(): void {
  gsap.globalTimeline.clear();
  gsap.globalTimeline.time(0);
  gsap.globalTimeline.startTime(0);
}

/** Advances GSAP's global timeline by the given number of seconds. */
export function advanceAnimationTime(seconds: number): void {
  gsap.updateRoot(gsap.globalTimeline.time() + seconds);
}
