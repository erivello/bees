import { describe, expect, it } from 'vitest';
import {
  BENCHMARK_PHASES,
  BUDGET_TOLERANCE_RATIO,
  DESKTOP_BUDGET_FPS,
  frameStatistics,
  isBenchmarkEnabled,
  meetsBudget,
  type FrameStatistics,
} from './benchmark';

const FRAME_AT_60_FPS = 1000 / 60;

describe('frame statistics', () => {
  it('reports no frames for empty or invalid input', () => {
    for (const samples of [[], [0], [-16], [Number.NaN], [Infinity]]) {
      expect(frameStatistics(samples)).toEqual({
        frames: 0,
        averageFps: 0,
        onePercentLowFps: 0,
        worstFrameMs: 0,
      });
    }
  });

  it('reports 60 FPS for steady 60 Hz frames', () => {
    const stats = frameStatistics(Array.from({ length: 120 }, () => FRAME_AT_60_FPS));

    expect(stats.frames).toBe(120);
    expect(stats.averageFps).toBeCloseTo(60, 6);
    expect(stats.onePercentLowFps).toBeCloseTo(60, 6);
    expect(stats.worstFrameMs).toBeCloseTo(FRAME_AT_60_FPS, 6);
  });

  it('drops the 1% low when a few frames stall', () => {
    // 200 frames: two are slow, so the slowest 1% is exactly those two.
    const samples = Array.from({ length: 198 }, () => FRAME_AT_60_FPS).concat([100, 200]);
    const stats = frameStatistics(samples);

    expect(stats.frames).toBe(200);
    expect(stats.worstFrameMs).toBe(200);
    expect(stats.onePercentLowFps).toBeCloseTo(1000 / 150, 6);
    expect(stats.averageFps).toBeGreaterThan(1000 / 150);
    expect(stats.averageFps).toBeLessThan(60);
  });

  it('uses the single slowest frame when fewer than 100 were drawn', () => {
    const stats = frameStatistics([10, 20, 50]);

    expect(stats.worstFrameMs).toBe(50);
    expect(stats.onePercentLowFps).toBeCloseTo(20, 6);
  });
});

describe('budget check', () => {
  it('passes at or above the target average and fails otherwise', () => {
    const sixty = frameStatistics(Array.from({ length: 60 }, () => FRAME_AT_60_FPS));
    const twenty = frameStatistics(Array.from({ length: 60 }, () => 50));

    expect(meetsBudget(sixty, 30)).toBe(true);
    expect(meetsBudget(sixty, 60)).toBe(true);
    expect(meetsBudget(twenty, 30)).toBe(false);
    expect(meetsBudget(twenty, 60)).toBe(false);
  });

  it('never passes a phase with no frames', () => {
    expect(meetsBudget(frameStatistics([]), 30)).toBe(false);
  });

  it('tolerates displays that refresh just below the nominal budget', () => {
    // 59.94 Hz is a common desktop panel refresh and can never average 60.
    const vsync5994 = frameStatistics(Array.from({ length: 120 }, () => 1000 / 59.94));
    const vsync2997 = frameStatistics(Array.from({ length: 60 }, () => 1000 / 29.97));

    expect(vsync5994.averageFps).toBeLessThan(60);
    expect(meetsBudget(vsync5994, 60)).toBe(true);
    expect(vsync2997.averageFps).toBeLessThan(30);
    expect(meetsBudget(vsync2997, 30)).toBe(true);
  });

  it('pins the tolerance boundary', () => {
    const atLimit: FrameStatistics = {
      frames: 120,
      averageFps: DESKTOP_BUDGET_FPS * (1 - BUDGET_TOLERANCE_RATIO),
      onePercentLowFps: DESKTOP_BUDGET_FPS,
      worstFrameMs: FRAME_AT_60_FPS,
    };
    const justBelow: FrameStatistics = { ...atLimit, averageFps: atLimit.averageFps - 0.01 };

    expect(meetsBudget(atLimit, DESKTOP_BUDGET_FPS)).toBe(true);
    expect(meetsBudget(justBelow, DESKTOP_BUDGET_FPS)).toBe(false);
  });

  it('tolerates a 60 Hz run with a few dropped frames', () => {
    // 238 steady frames and two that took twice as long: just under 60 FPS.
    const samples = Array.from({ length: 238 }, () => FRAME_AT_60_FPS).concat([
      FRAME_AT_60_FPS * 2,
      FRAME_AT_60_FPS * 2,
    ]);
    const stats = frameStatistics(samples);

    expect(stats.averageFps).toBeLessThan(DESKTOP_BUDGET_FPS);
    expect(meetsBudget(stats, DESKTOP_BUDGET_FPS)).toBe(true);
  });

  it('still fails a run below the tolerance', () => {
    const slow60 = frameStatistics(
      Array.from({ length: 60 }, () => 1000 / (60 * (1 - 2 * BUDGET_TOLERANCE_RATIO))),
    );
    const slow30 = frameStatistics(
      Array.from({ length: 30 }, () => 1000 / (30 * (1 - 2 * BUDGET_TOLERANCE_RATIO))),
    );

    expect(meetsBudget(slow60, 60)).toBe(false);
    expect(meetsBudget(slow30, 30)).toBe(false);
  });
});

describe('benchmark parameters', () => {
  it('lists the phases in measurement order, frame steps included', () => {
    expect(BENCHMARK_PHASES).toEqual([
      'orbit',
      'open',
      'extract',
      'turn',
      'rack',
      'putBack',
      'close',
    ]);
  });

  it('is off by default', () => {
    expect(isBenchmarkEnabled('')).toBe(false);
    expect(isBenchmarkEnabled('?renderer=webgl')).toBe(false);
    expect(isBenchmarkEnabled('?bench=0')).toBe(false);
    expect(isBenchmarkEnabled('?bench=false')).toBe(false);
  });

  it('turns on with ?bench or ?bench=1, also combined with other parameters', () => {
    expect(isBenchmarkEnabled('?bench')).toBe(true);
    expect(isBenchmarkEnabled('?bench=1')).toBe(true);
    expect(isBenchmarkEnabled('?renderer=webgl&bench=1&quality=minimum')).toBe(true);
  });

  it('ignores the casing of the value', () => {
    expect(isBenchmarkEnabled('?bench=TRUE')).toBe(true);
    expect(isBenchmarkEnabled('?bench=FALSE')).toBe(false);
  });
});
