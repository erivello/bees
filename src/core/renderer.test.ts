import { describe, expect, it } from 'vitest';
import { backendLabel, isWebGLForced } from './renderer';

describe('renderer backend preference', () => {
  it('uses WebGPU by default', () => {
    expect(isWebGLForced('')).toBe(false);
    expect(isWebGLForced('?foo=bar')).toBe(false);
    expect(isWebGLForced('?renderer=webgpu')).toBe(false);
  });

  it('forces the WebGL 2 fallback with ?renderer=webgl', () => {
    expect(isWebGLForced('?renderer=webgl')).toBe(true);
    expect(isWebGLForced('?renderer=WEBGL')).toBe(true);
    expect(isWebGLForced('?other=1&renderer=webgl')).toBe(true);
  });

  it('labels the active backend', () => {
    expect(backendLabel('webgpu')).toBe('WebGPU');
    expect(backendLabel('webgl')).toBe('WebGL 2');
  });
});
