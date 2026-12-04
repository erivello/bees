import { describe, expect, it } from 'vitest';
import { isDebugEnabled } from './debug-overlay';

describe('debug overlay switch', () => {
  it('is off by default', () => {
    expect(isDebugEnabled('')).toBe(false);
    expect(isDebugEnabled('?renderer=webgl')).toBe(false);
    expect(isDebugEnabled('?debug=0')).toBe(false);
    expect(isDebugEnabled('?debug=false')).toBe(false);
  });

  it('turns on with ?debug or ?debug=1', () => {
    expect(isDebugEnabled('?debug')).toBe(true);
    expect(isDebugEnabled('?debug=1')).toBe(true);
    expect(isDebugEnabled('?debug=true')).toBe(true);
    expect(isDebugEnabled('?renderer=webgl&debug=1')).toBe(true);
  });

  it('ignores the casing of the value', () => {
    expect(isDebugEnabled('?debug=TRUE')).toBe(true);
    expect(isDebugEnabled('?debug=FALSE')).toBe(false);
  });
});
