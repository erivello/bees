/**
 * What is currently moving in the scene, used to decide whether a frame must be
 * drawn. Rendering on demand (ADR 0010): a scene at rest does not redraw, but
 * input, the orbit damping tail and any GSAP animation keep it drawing until
 * they end.
 */
export interface FrameState {
  /** Orbit or zoom input is being applied right now. */
  readonly input: boolean;
  /** The orbit controls are still easing to rest after input (damping tail). */
  readonly damping: boolean;
  /** A GSAP animation is running. */
  readonly animating: boolean;
  /**
   * Live bees are in the camera's view, so the scene is never at rest (ADR
   * 0011). A held frame with its swarm, or a racked frame in view, keeps drawing
   * every frame; with the hive closed and no bees in view it stays idle.
   */
  readonly liveBees: boolean;
}

export interface RenderScheduler {
  /**
   * Marks the scene dirty after a change that has no ongoing state, such as a
   * resize, a settings change or the first frame. Temporal effects may ask for
   * extra settling frames to accumulate, always bounded.
   */
  invalidate(settleFrames?: number): void;
  /** Whether to draw this frame. Consumes one-shot invalidations and settling frames. */
  shouldRender(state: FrameState): boolean;
}

/**
 * Keeps the render-on-demand policy in one place so it can be tested without a
 * renderer or a browser: draw while anything moves, plus one frame per explicit
 * invalidation.
 */
export function createRenderScheduler(): RenderScheduler {
  // The first frame must always be drawn, as soon as the scene is ready.
  let invalidated = true;
  // Frames still owed to a temporal effect after a change. Kept bounded so the
  // scene always comes back to rest.
  let settling = 0;

  return {
    invalidate(settleFrames = 0): void {
      invalidated = true;
      settling = Math.max(settling, settleFrames);
    },

    shouldRender({ input, damping, animating, liveBees }: FrameState): boolean {
      const render = invalidated || input || damping || animating || liveBees || settling > 0;
      invalidated = false;
      if (settling > 0) {
        settling -= 1;
      }
      return render;
    },
  };
}
