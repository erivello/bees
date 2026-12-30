/**
 * Performance benchmark statistics (SPEC §12.1, ADR 0010). These functions are
 * pure and free of Three.js and DOM: the UI records the duration of each drawn
 * frame and asks this module for the average FPS, the 1% low and the worst
 * frame. The scripted benchmark reuses the same numbers so the on-screen result
 * and the tests cannot drift apart.
 */

/** The parts of the scripted benchmark, in the order it measures them. */
export const BENCHMARK_PHASES = [
  'orbit',
  'open',
  'extract',
  'turn',
  'rack',
  'putBack',
  'close',
] as const;

export type BenchmarkPhase = (typeof BENCHMARK_PHASES)[number];

/** The budgets the PRD sets: 30 FPS on the reference phone and 60 on desktop. */
export const PHONE_BUDGET_FPS = 30;
export const DESKTOP_BUDGET_FPS = 60;

/**
 * A display that refreshes just below the nominal budget still counts as met:
 * vsync at 59.94 Hz can never average the full 60 FPS. The 1% slack covers that
 * refresh and the timing noise of `requestAnimationFrame` without accepting a
 * genuinely slower run.
 */
export const BUDGET_TOLERANCE_RATIO = 0.01;

/** Average FPS, 1% low FPS and worst frame time for a set of frame durations. */
export interface FrameStatistics {
  /** Frames that contributed to the statistics. */
  readonly frames: number;
  /** Frames per second from the mean frame duration. */
  readonly averageFps: number;
  /** FPS of the slowest 1% of frames: the stutter people actually notice. */
  readonly onePercentLowFps: number;
  /** The longest single frame, in milliseconds. */
  readonly worstFrameMs: number;
}

const EMPTY_STATISTICS: FrameStatistics = {
  frames: 0,
  averageFps: 0,
  onePercentLowFps: 0,
  worstFrameMs: 0,
};

function validSamples(frameTimesMs: readonly number[]): number[] {
  return frameTimesMs.filter((value) => Number.isFinite(value) && value > 0);
}

/**
 * Summarises frame durations. The mean gives the average FPS; the 1% low is the
 * mean of the slowest 1% of frames (at least one), converted to FPS, so a long
 * stall lowers it sharply. Empty or invalid input reports zero frames.
 */
export function frameStatistics(frameTimesMs: readonly number[]): FrameStatistics {
  const samples = validSamples(frameTimesMs);
  const frames = samples.length;

  if (frames === 0) {
    return EMPTY_STATISTICS;
  }

  let total = 0;
  let worstFrameMs = 0;
  for (const frameTime of samples) {
    total += frameTime;
    worstFrameMs = Math.max(worstFrameMs, frameTime);
  }

  const slowestCount = Math.max(1, Math.ceil(frames / 100));
  const slowest = [...samples].sort((a, b) => b - a).slice(0, slowestCount);
  const slowestMean = slowest.reduce((sum, value) => sum + value, 0) / slowestCount;

  return {
    frames,
    averageFps: 1000 / (total / frames),
    onePercentLowFps: 1000 / slowestMean,
    worstFrameMs,
  };
}

/** What the scene was doing when a frame was drawn. */
export type FrameActivity = 'preparing' | 'moving' | 'still';

/** One frame interval of the benchmark, split by where its time went. */
export interface FrameSample {
  /** From the start of this frame to the start of the next, in milliseconds. */
  readonly durationMs: number;
  /** When the frame started, in milliseconds from the start of its phase. */
  readonly atMs: number;
  /** JavaScript outside the draw: animations, controls, comb preparation. */
  readonly codeMs: number;
  /** JavaScript inside the draw call: scene traversal, uploads, GPU commands. */
  readonly drawMs: number;
  readonly activity: FrameActivity;
}

/** The longest frame of a phase and how it compares with the others. */
export interface WorstFrame {
  readonly sample: FrameSample;
  /** Time spent outside our JavaScript: the GPU, the browser or the display. */
  readonly waitMs: number;
  /** How many frames missed the 30 FPS budget, the worst one included. */
  readonly slowFrames: number;
}

/**
 * Finds the longest frame of a phase and splits its time, so a stall can be
 * traced to a moment and to our code, the draw or the wait for the GPU. The
 * first of equally long frames wins; no samples give null.
 */
export function worstFrame(samples: readonly FrameSample[]): WorstFrame | null {
  const slowLimitMs = 1000 / (PHONE_BUDGET_FPS * (1 - BUDGET_TOLERANCE_RATIO));
  let worst: FrameSample | null = null;
  let slowFrames = 0;
  for (const sample of samples) {
    if (worst === null || sample.durationMs > worst.durationMs) {
      worst = sample;
    }
    if (sample.durationMs > slowLimitMs) {
      slowFrames += 1;
    }
  }
  if (worst === null) {
    return null;
  }
  return {
    sample: worst,
    waitMs: Math.max(0, worst.durationMs - worst.codeMs - worst.drawMs),
    slowFrames,
  };
}

/**
 * Whether a measured phase meets a target FPS, judged on its average. The
 * target keeps a small tolerance so a display capped just under the budget by
 * vsync (59.94 Hz, for example) is not reported as a failure.
 */
export function meetsBudget(statistics: FrameStatistics, targetFps: number): boolean {
  return statistics.frames > 0 && statistics.averageFps >= targetFps * (1 - BUDGET_TOLERANCE_RATIO);
}

/** Whether the URL asks for the scripted benchmark with `?bench=1`. */
export function isBenchmarkEnabled(search: string): boolean {
  const value = new URLSearchParams(search).get('bench');
  if (value === null) {
    return false;
  }
  const normalised = value.toLowerCase();
  return normalised !== '0' && normalised !== 'false';
}
