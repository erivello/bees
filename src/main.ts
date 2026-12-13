import './style.css';
import { createApp } from './core/app';
import { applyDocumentTranslations, t } from './core/i18n';
import { getBrowserStorage } from './core/quality-store';
import { loadSettingsPanelOpen, saveSettingsPanelOpen } from './core/settings-panel-store';
import { isBenchmarkEnabled } from './domain/benchmark';
import { initialSettingsPanelOpen } from './domain/settings-panel';
import { createBenchmark } from './features/ui/benchmark';
import { createDebugOverlay, isDebugEnabled } from './features/ui/debug-overlay';
import { createOverlay } from './features/ui/overlay';
import { createSettingsPanel } from './features/ui/settings-panel';

applyDocumentTranslations();

const canvas = document.querySelector<HTMLCanvasElement>('#scene');
const uiRoot = document.querySelector<HTMLElement>('#ui');

if (!canvas || !uiRoot) {
  throw new Error('Scene canvas or UI root is missing from the page.');
}

const overlay = createOverlay(uiRoot);
const debugOverlay = isDebugEnabled(window.location.search) ? createDebugOverlay(uiRoot) : null;
const benchmark = isBenchmarkEnabled(window.location.search) ? createBenchmark(uiRoot) : null;

createApp(canvas, overlay, debugOverlay, benchmark)
  .then((app) => {
    createSettingsPanel(uiRoot, {
      tier: app.qualityTier,
      sky: app.skySettings,
      onChange: (tier) => app.setQualityTier(tier),
      onSkyChange: (sky) => app.setSkySettings(sky),
      open: initialSettingsPanelOpen(loadSettingsPanelOpen(getBrowserStorage()), window.innerWidth),
      onOpenChange: (open) => saveSettingsPanelOpen(getBrowserStorage(), open),
    });
  })
  .catch((error: unknown) => {
    console.error(error);
    overlay.setStatus(t('scene.error'));
  });
