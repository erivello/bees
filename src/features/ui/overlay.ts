import { t } from '../../core/i18n';

/** One button of the held-frame controls. */
export interface OverlayAction {
  readonly text: string;
  readonly onAction: () => void;
}

export interface Overlay {
  setStatus(text: string): void;
  /**
   * Shows the discreet label and the action buttons of the frame held in the
   * close-up view, e.g. to turn it over or put it back.
   */
  showFrameControls(label: string, actions: readonly OverlayAction[]): void;
  /** Hides the held-frame label and its action buttons. */
  hideFrameControls(): void;
}

/** Minimal Italian overlay above the 3D scene. All text comes from the translation file. */
export function createOverlay(root: HTMLElement): Overlay {
  const title = document.createElement('h1');
  title.textContent = t('app.title');

  const status = document.createElement('p');
  status.textContent = t('scene.loading');

  const controls = document.createElement('div');
  controls.className = 'frame-controls';
  controls.hidden = true;

  const label = document.createElement('p');
  label.className = 'frame-controls__label';
  label.setAttribute('role', 'status');

  const buttons = document.createElement('div');
  buttons.className = 'frame-controls__buttons';

  controls.append(label, buttons);
  root.append(title, status, controls);

  return {
    setStatus(text: string): void {
      status.textContent = text;
    },

    showFrameControls(text: string, actions: readonly OverlayAction[]): void {
      label.textContent = text;
      buttons.replaceChildren(
        ...actions.map((action) => {
          const button = document.createElement('button');
          button.type = 'button';
          button.className = 'action-button';
          button.textContent = action.text;
          button.addEventListener('click', action.onAction);
          return button;
        }),
      );
      controls.hidden = false;
    },

    hideFrameControls(): void {
      controls.hidden = true;
      label.textContent = '';
      buttons.replaceChildren();
    },
  };
}
