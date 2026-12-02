import { t } from '../../core/i18n';

export interface Overlay {
  setStatus(text: string): void;
}

/** Minimal Italian overlay above the 3D scene. All text comes from the translation file. */
export function createOverlay(root: HTMLElement): Overlay {
  const title = document.createElement('h1');
  title.textContent = t('app.title');

  const status = document.createElement('p');
  status.textContent = t('scene.loading');

  root.append(title, status);

  return {
    setStatus(text: string): void {
      status.textContent = text;
    },
  };
}
