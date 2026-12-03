import { gsap } from 'gsap';

export type FrameCallback = (deltaSeconds: number, elapsedSeconds: number) => void;

/**
 * Run a callback on every GSAP tick, so scene animations and rendering share
 * one clock (ADR 0008). Returns a function that stops it.
 */
export function startLoop(callback: FrameCallback): () => void {
  const tick = (timeSeconds: number, deltaMilliseconds: number) => {
    callback(deltaMilliseconds / 1000, timeSeconds);
  };

  gsap.ticker.add(tick);

  return () => gsap.ticker.remove(tick);
}
