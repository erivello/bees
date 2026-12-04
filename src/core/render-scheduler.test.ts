import { describe, expect, it } from 'vitest';
import { createRenderScheduler } from './render-scheduler';

const idle = { input: false, damping: false, animating: false };

describe('render scheduler', () => {
  it('draws the first frame and then stays idle at rest (R3.a)', () => {
    const scheduler = createRenderScheduler();

    expect(scheduler.shouldRender(idle)).toBe(true);
    expect(scheduler.shouldRender(idle)).toBe(false);
    expect(scheduler.shouldRender(idle)).toBe(false);
  });

  it('keeps drawing while orbit or zoom input is active (R3.b)', () => {
    const scheduler = createRenderScheduler();
    scheduler.shouldRender(idle);

    expect(scheduler.shouldRender({ ...idle, input: true })).toBe(true);
    expect(scheduler.shouldRender({ ...idle, input: true })).toBe(true);
    expect(scheduler.shouldRender(idle)).toBe(false);
  });

  it('keeps drawing through the damping tail (R3.b)', () => {
    const scheduler = createRenderScheduler();
    scheduler.shouldRender(idle);

    expect(scheduler.shouldRender({ ...idle, damping: true })).toBe(true);
    expect(scheduler.shouldRender({ ...idle, damping: true })).toBe(true);
    expect(scheduler.shouldRender(idle)).toBe(false);
  });

  it('keeps drawing while a GSAP animation runs (R3.b)', () => {
    const scheduler = createRenderScheduler();
    scheduler.shouldRender(idle);

    expect(scheduler.shouldRender({ ...idle, animating: true })).toBe(true);
    expect(scheduler.shouldRender({ ...idle, animating: true })).toBe(true);
    expect(scheduler.shouldRender(idle)).toBe(false);
  });

  it('draws one extra frame after a resize or settings change', () => {
    const scheduler = createRenderScheduler();
    scheduler.shouldRender(idle);

    scheduler.invalidate();
    expect(scheduler.shouldRender(idle)).toBe(true);
    expect(scheduler.shouldRender(idle)).toBe(false);
  });

  it('does not leave a pending invalidation behind when already moving', () => {
    const scheduler = createRenderScheduler();
    scheduler.shouldRender(idle);

    scheduler.invalidate();
    expect(scheduler.shouldRender({ ...idle, animating: true })).toBe(true);
    expect(scheduler.shouldRender(idle)).toBe(false);
  });
});
