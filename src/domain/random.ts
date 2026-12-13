/**
 * A deterministic pseudo-random generator, the one the spring colony, the comb
 * and the bees all use: the same seed always produces the same sequence (ADR
 * 0004). Pure and free of Three.js, so it can be unit tested.
 */
export function mulberry32(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let value = state;
    value = Math.imul(value ^ (value >>> 15), value | 1);
    value ^= value + Math.imul(value ^ (value >>> 7), value | 61);
    return ((value ^ (value >>> 14)) >>> 0) / 4294967296;
  };
}
