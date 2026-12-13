/**
 * Widest viewport, in CSS pixels, that counts as a narrow (phone) screen: there
 * the settings panel starts closed so it does not cover the frame controls
 * (SPEC §9, tecnica).
 */
export const NARROW_SCREEN_MAX_WIDTH = 640;

/**
 * Whether the settings panel starts open. The user's last choice wins; on a
 * first visit it is open on wide screens and closed on narrow ones.
 */
export function initialSettingsPanelOpen(saved: boolean | null, viewportWidth: number): boolean {
  if (saved !== null) {
    return saved;
  }
  return viewportWidth > NARROW_SCREEN_MAX_WIDTH;
}
