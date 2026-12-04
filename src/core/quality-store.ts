import { parseQualityTier, type QualityTier } from '../domain/quality';

/** Key under which the chosen quality tier is remembered between visits. */
export const QUALITY_STORAGE_KEY = 'bees.quality';

/** The slice of the Web Storage API the quality choice uses, for easy testing. */
export interface QualityStorage {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

/**
 * The browser's localStorage, or `null` when it is unavailable (private mode,
 * disabled storage, no browser). Every access stays inside this guard so the
 * app keeps working without persistence.
 */
export function getBrowserStorage(): QualityStorage | null {
  try {
    return typeof window === 'undefined' ? null : window.localStorage;
  } catch {
    return null;
  }
}

/**
 * Reads the remembered tier. An absent value, a storage error or garbage in the
 * key all return `null`, so the caller falls back to the automatic choice.
 */
export function loadQualityTier(storage: QualityStorage | null): QualityTier | null {
  if (storage === null) {
    return null;
  }

  try {
    return parseQualityTier(storage.getItem(QUALITY_STORAGE_KEY));
  } catch {
    return null;
  }
}

/** Remembers the tier, silently ignoring a storage that rejects the write. */
export function saveQualityTier(storage: QualityStorage | null, tier: QualityTier): void {
  if (storage === null) {
    return;
  }

  try {
    storage.setItem(QUALITY_STORAGE_KEY, tier);
  } catch {
    // The choice still applies for this visit; only persistence is lost.
  }
}
