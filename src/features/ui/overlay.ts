import { t } from '../../core/i18n';

export interface Overlay {
  setStatus(text: string): void;
  /** Shows a single action button above the scene, e.g. to put a frame back. */
  showAction(text: string, onAction: () => void): void;
  /** Hides the action button. */
  hideAction(): void;
}

/** Minimal Italian overlay above the 3D scene. All text comes from the translation file. */
export function createOverlay(root: HTMLElement): Overlay {
  const title = document.createElement('h1');
  title.textContent = t('app.title');

  const status = document.createElement('p');
  status.textContent = t('scene.loading');

  const action = document.createElement('button');
  action.type = 'button';
  action.className = 'action-button';
  action.hidden = true;

  let actionHandler: (() => void) | null = null;
  action.addEventListener('click', () => {
    actionHandler?.();
  });

  root.append(title, status, action);

  return {
    setStatus(text: string): void {
      status.textContent = text;
    },

    showAction(text: string, onAction: () => void): void {
      action.textContent = text;
      actionHandler = onAction;
      action.hidden = false;
    },

    hideAction(): void {
      action.hidden = true;
      actionHandler = null;
    },
  };
}
