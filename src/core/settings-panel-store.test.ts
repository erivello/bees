import { describe, expect, it } from 'vitest';
import {
  loadSettingsPanelOpen,
  saveSettingsPanelOpen,
  SETTINGS_PANEL_STORAGE_KEY,
} from './settings-panel-store';

function memoryStorage(initial: Record<string, string> = {}) {
  const values = new Map(Object.entries(initial));
  return {
    values,
    getItem: (key: string) => values.get(key) ?? null,
    setItem: (key: string, value: string) => {
      values.set(key, value);
    },
  };
}

describe('settings panel store', () => {
  it('remembers an open and a closed panel', () => {
    const storage = memoryStorage();
    saveSettingsPanelOpen(storage, false);
    expect(storage.values.get(SETTINGS_PANEL_STORAGE_KEY)).toBe('closed');
    expect(loadSettingsPanelOpen(storage)).toBe(false);

    saveSettingsPanelOpen(storage, true);
    expect(loadSettingsPanelOpen(storage)).toBe(true);
  });

  it('returns null when nothing usable is stored', () => {
    expect(loadSettingsPanelOpen(null)).toBeNull();
    expect(loadSettingsPanelOpen(memoryStorage())).toBeNull();
    expect(
      loadSettingsPanelOpen(memoryStorage({ [SETTINGS_PANEL_STORAGE_KEY]: 'maybe' })),
    ).toBeNull();
  });

  it('survives a storage that throws', () => {
    const broken = {
      getItem: () => {
        throw new Error('denied');
      },
      setItem: () => {
        throw new Error('denied');
      },
    };
    expect(loadSettingsPanelOpen(broken)).toBeNull();
    expect(() => saveSettingsPanelOpen(broken, true)).not.toThrow();
  });
});
