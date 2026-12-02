export type FrameCallback = (deltaSeconds: number, elapsedSeconds: number) => void;

/** Run a callback on every animation frame. Returns a function that stops it. */
export function startLoop(callback: FrameCallback): () => void {
  let previousTime = performance.now();
  const startTime = previousTime;
  let frameId = 0;

  const tick = (now: number) => {
    const deltaSeconds = (now - previousTime) / 1000;
    previousTime = now;
    callback(deltaSeconds, (now - startTime) / 1000);
    frameId = window.requestAnimationFrame(tick);
  };

  frameId = window.requestAnimationFrame(tick);

  return () => window.cancelAnimationFrame(frameId);
}
