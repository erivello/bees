import { t } from '../../core/i18n';
import { parseQualityTier, QUALITY_TIERS, type QualityTier } from '../../domain/quality';

const QUALITY_LABEL_KEYS: Record<QualityTier, string> = {
  high: 'settings.qualityHigh',
  medium: 'settings.qualityMedium',
  low: 'settings.qualityLow',
  minimum: 'settings.qualityMinimum',
};

export interface SettingsPanelOptions {
  /** The tier the app is currently using. */
  readonly tier: QualityTier;
  /** Called when the user picks another tier. */
  onChange(tier: QualityTier): void;
}

/**
 * Settings panel above the 3D scene. For now it holds the quality selector
 * only; hour, month and weather will join it in this phase. All text comes from
 * the translation file and the tier switches without reloading.
 */
export function createSettingsPanel(root: HTMLElement, options: SettingsPanelOptions): HTMLElement {
  const panel = document.createElement('section');
  panel.className = 'settings-panel';
  panel.setAttribute('aria-label', t('settings.title'));

  const heading = document.createElement('h2');
  heading.textContent = t('settings.title');

  const label = document.createElement('label');
  label.className = 'settings-panel__label';
  label.textContent = t('settings.quality');

  const select = document.createElement('select');
  select.className = 'settings-panel__select';
  label.append(select);

  for (const tier of QUALITY_TIERS) {
    const option = document.createElement('option');
    option.value = tier;
    option.textContent = t(QUALITY_LABEL_KEYS[tier]);
    select.append(option);
  }

  select.value = options.tier;
  select.addEventListener('change', () => {
    const tier = parseQualityTier(select.value);
    if (tier !== null) {
      options.onChange(tier);
    }
  });

  panel.append(heading, label);
  root.append(panel);

  return panel;
}
