import { describe, expect, it } from 'vitest';
import { loadSkySettings, saveSkySettings, SKY_STORAGE_KEY } from './environment-store';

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

describe('remembered sky choice', () => {
  it('reads a previously saved hour, month and weather', () => {
    const storage = memoryStorage({
      [SKY_STORAGE_KEY]: JSON.stringify({ hour: 18, month: 12, weather: 'rain' }),
    });

    expect(loadSkySettings(storage)).toEqual({ hour: 18, month: 12, weather: 'rain' });
  });

  it('falls back to the defaults when nothing is stored', () => {
    expect(loadSkySettings(memoryStorage())).toBeNull();
  });

  it('ignores malformed JSON and out-of-range fields', () => {
    expect(loadSkySettings(memoryStorage({ [SKY_STORAGE_KEY]: '{not json' }))).toBeNull();
    expect(
      loadSkySettings(memoryStorage({ [SKY_STORAGE_KEY]: JSON.stringify({ hour: 24 }) })),
    ).toBeNull();
  });

  it('saves the choice under the sky key and reads it back', () => {
    const storage = memoryStorage();
    const choice = { hour: 6, month: 3, weather: 'cloudy' } as const;

    saveSkySettings(storage, choice);

    expect(storage.values.get(SKY_STORAGE_KEY)).toBe(JSON.stringify(choice));
    expect(loadSkySettings(storage)).toEqual(choice);
  });

  it('does not throw when storage is unavailable or rejects the access', () => {
    const broken = {
      getItem(): string | null {
        throw new Error('blocked');
      },
      setItem(): void {
        throw new Error('blocked');
      },
    };

    expect(loadSkySettings(null)).toBeNull();
    expect(() => saveSkySettings(null, { hour: 10, month: 5, weather: 'sunny' })).not.toThrow();
    expect(loadSkySettings(broken)).toBeNull();
    expect(() => saveSkySettings(broken, { hour: 10, month: 5, weather: 'sunny' })).not.toThrow();
  });
});
