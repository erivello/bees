import { t } from '../../core/i18n';

/** One button of the held-frame controls. */
export interface OverlayAction {
  readonly text: string;
  readonly onAction: () => void;
}

export interface Overlay {
  setStatus(text: string): void;
  /**
   * Shows a short message above the scene that fades away on its own, e.g. why
   * an action is blocked.
   */
  showMessage(text: string): void;
  /**
   * Shows the discreet label and the action buttons of the frame held in the
   * close-up view, e.g. to turn it over or put it back. Until they are hidden
   * the title and hint get a light background, to be readable over the comb.
   */
  showFrameControls(label: string, actions: readonly OverlayAction[]): void;
  /** Hides the held-frame label and its action buttons. */
  hideFrameControls(): void;
  /**
   * Shows the identification card of a cell on the held frame: its name and a
   * one-line explanation (R15).
   */
  showCellCard(name: string, explanation: string): void;
  /** Hides the identification card. */
  hideCellCard(): void;
}

/** How long a `showMessage` notice stays on screen. */
const MESSAGE_TIMEOUT_MS = 3500;

/** Minimal Italian overlay above the 3D scene. All text comes from the translation file. */
export function createOverlay(root: HTMLElement): Overlay {
  const title = document.createElement('h1');
  title.textContent = t('app.title');

  const status = document.createElement('p');
  status.textContent = t('scene.loading');

  const message = document.createElement('p');
  message.className = 'notice';
  message.setAttribute('role', 'alert');
  message.hidden = true;

  const controls = document.createElement('div');
  controls.className = 'frame-controls';
  controls.hidden = true;

  const label = document.createElement('p');
  label.className = 'frame-controls__label';
  label.setAttribute('role', 'status');

  const buttons = document.createElement('div');
  buttons.className = 'frame-controls__buttons';

  controls.append(label, buttons);

  const cellCard = document.createElement('div');
  cellCard.className = 'cell-card';
  cellCard.setAttribute('role', 'status');
  cellCard.setAttribute('aria-live', 'polite');
  cellCard.hidden = true;

  const cellName = document.createElement('p');
  cellName.className = 'cell-card__name';

  const cellExplanation = document.createElement('p');
  cellExplanation.className = 'cell-card__explanation';

  cellCard.append(cellName, cellExplanation);
  root.append(title, status, message, controls, cellCard);

  let messageTimer: ReturnType<typeof setTimeout> | null = null;

  return {
    setStatus(text: string): void {
      status.textContent = text;
    },

    showMessage(text: string): void {
      message.textContent = text;
      message.hidden = false;
      if (messageTimer !== null) {
        clearTimeout(messageTimer);
      }
      messageTimer = setTimeout(() => {
        message.hidden = true;
        messageTimer = null;
      }, MESSAGE_TIMEOUT_MS);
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
      root.classList.add('ui--frame-held');
    },

    hideFrameControls(): void {
      controls.hidden = true;
      root.classList.remove('ui--frame-held');
      label.textContent = '';
      buttons.replaceChildren();
    },

    showCellCard(name: string, explanation: string): void {
      cellName.textContent = name;
      cellExplanation.textContent = explanation;
      cellCard.hidden = false;
    },

    hideCellCard(): void {
      cellCard.hidden = true;
      cellName.textContent = '';
      cellExplanation.textContent = '';
    },
  };
}
