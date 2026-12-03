import './style.css';
import { createApp } from './core/app';
import { applyDocumentTranslations, t } from './core/i18n';
import { createOverlay } from './features/ui/overlay';

applyDocumentTranslations();

const canvas = document.querySelector<HTMLCanvasElement>('#scene');
const uiRoot = document.querySelector<HTMLElement>('#ui');

if (!canvas || !uiRoot) {
  throw new Error('Scene canvas or UI root is missing from the page.');
}

const overlay = createOverlay(uiRoot);
createApp(canvas, overlay).catch((error: unknown) => {
  console.error(error);
  overlay.setStatus(t('scene.error'));
});
