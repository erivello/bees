import { describe, expect, it } from 'vitest';
import { initialSettingsPanelOpen, NARROW_SCREEN_MAX_WIDTH } from './settings-panel';

describe('initial state of the settings panel', () => {
  it('starts open on a wide screen and closed on a phone', () => {
    expect(initialSettingsPanelOpen(null, 1280)).toBe(true);
    expect(initialSettingsPanelOpen(null, NARROW_SCREEN_MAX_WIDTH + 1)).toBe(true);
    expect(initialSettingsPanelOpen(null, NARROW_SCREEN_MAX_WIDTH)).toBe(false);
    expect(initialSettingsPanelOpen(null, 393)).toBe(false);
  });

  it("keeps the user's last choice whatever the screen", () => {
    expect(initialSettingsPanelOpen(true, 393)).toBe(true);
    expect(initialSettingsPanelOpen(false, 1280)).toBe(false);
  });
});
