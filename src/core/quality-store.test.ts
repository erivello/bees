import { describe, expect, it } from 'vitest';
import { loadQualityTier, QUALITY_STORAGE_KEY, saveQualityTier } from './quality-store';

function memoryStorage(initial: Record<string, string> = {}) {
  const values = new Map(Object.entries(initial));

  return {
    values,
    getItem(key: string): string | null {
      return values.get(key) ?? null;
    },
    setItem(key: string, value: string): void {
      values.set(key, value);
    },
  };
}

describe('remembered quality tier', () => {
  it('reads a previously saved tier', () => {
    const storage = memoryStorage({ [QUALITY_STORAGE_KEY]: 'low' });
    expect(loadQualityTier(storage)).toBe('low');
  });

  it('falls back to the automatic choice when nothing is stored', () => {
    expect(loadQualityTier(memoryStorage())).toBeNull();
  });

  it('ignores garbage in the stored value', () => {
    const storage = memoryStorage({ [QUALITY_STORAGE_KEY]: 'ultra' });
    expect(loadQualityTier(storage)).toBeNull();
  });

  it('saves the tier under the quality key', () => {
    const storage = memoryStorage();
    saveQualityTier(storage, 'minimum');
    expect(storage.values.get(QUALITY_STORAGE_KEY)).toBe('minimum');
    expect(loadQualityTier(storage)).toBe('minimum');
  });

  it('does not throw when storage is unavailable', () => {
    expect(loadQualityTier(null)).toBeNull();
    expect(() => saveQualityTier(null, 'high')).not.toThrow();
  });

  it('does not throw when storage rejects reads or writes', () => {
    const broken = {
      getItem(): string | null {
        throw new Error('blocked');
      },
      setItem(): void {
        throw new Error('blocked');
      },
    };

    expect(loadQualityTier(broken)).toBeNull();
    expect(() => saveQualityTier(broken, 'medium')).not.toThrow();
  });
});
