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

/** Drives the real render-loop callback while advancing scene tweens frame by frame. */
export function advanceAnimationFrames(
  seconds: number,
  frame: () => void,
  isPreparing: () => boolean,
): void {
  // Tests simulate the brief pre-rise draws separately from tween time.
  let prepared = false;
  for (let step = 0; isPreparing(); step += 1) {
    if (step > 20) throw new Error('Comb preparation did not finish');
    frame();
    prepared = true;
  }
  if (prepared) frame(); // Show the complete comb and start the GSAP rise.
  const steps = Math.ceil(seconds * 60);
  for (let step = 0; step < steps; step += 1) {
    advanceAnimationTime(seconds / steps);
    frame();
  }
}
