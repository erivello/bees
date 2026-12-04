import { parseSkySettings, type SkySettings } from '../domain/sky';

/** Key under which the hour, month and weather are remembered between visits. */
export const SKY_STORAGE_KEY = 'bees.sky';

/** The slice of the Web Storage API the sky choice uses, for easy testing. */
export interface SkyStorage {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

/**
 * Reads the remembered hour, month and weather. An absent value, a storage
 * error, malformed JSON or a field out of range all return `null`, so the
 * caller falls back to the first-visit defaults.
 */
export function loadSkySettings(storage: SkyStorage | null): SkySettings | null {
  if (storage === null) {
    return null;
  }

  try {
    const raw = storage.getItem(SKY_STORAGE_KEY);
    return raw === null ? null : parseSkySettings(JSON.parse(raw));
  } catch {
    return null;
  }
}

/** Remembers the sky choice, silently ignoring a storage that rejects the write. */
export function saveSkySettings(storage: SkyStorage | null, settings: SkySettings): void {
  if (storage === null) {
    return;
  }

  try {
    storage.setItem(SKY_STORAGE_KEY, JSON.stringify(settings));
  } catch {
    // The choice still applies for this visit; only persistence is lost.
  }
}
