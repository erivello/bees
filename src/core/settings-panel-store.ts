import type { QualityStorage } from './quality-store';

/** Key under which the open or closed settings panel is remembered between visits. */
export const SETTINGS_PANEL_STORAGE_KEY = 'bees.settingsOpen';

/**
 * Reads whether the user left the settings panel open. An absent value, a
 * storage error or garbage in the key all return `null`, so the caller falls
 * back to the default for the screen size.
 */
export function loadSettingsPanelOpen(storage: QualityStorage | null): boolean | null {
  if (storage === null) {
    return null;
  }

  try {
    const raw = storage.getItem(SETTINGS_PANEL_STORAGE_KEY);
    if (raw === 'open') {
      return true;
    }
    if (raw === 'closed') {
      return false;
    }
    return null;
  } catch {
    return null;
  }
}

/** Remembers whether the panel is open, silently ignoring a storage that rejects the write. */
export function saveSettingsPanelOpen(storage: QualityStorage | null, open: boolean): void {
  if (storage === null) {
    return;
  }

  try {
    storage.setItem(SETTINGS_PANEL_STORAGE_KEY, open ? 'open' : 'closed');
  } catch {
    // The choice still applies for this visit; only persistence is lost.
  }
}
