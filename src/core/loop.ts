import { gsap } from 'gsap';

export type FrameCallback = () => void;

/**
 * Run a callback on every GSAP tick, so scene animations and rendering share
 * one clock (ADR 0008). A hidden tab no longer skips animations to the end:
 * GSAP's default lag smoothing resumes them where they were. Returns a function
 * that stops it.
 */
export function startLoop(callback: FrameCallback): () => void {
  const tick = () => callback();

  gsap.ticker.add(tick);

  return () => gsap.ticker.remove(tick);
}
