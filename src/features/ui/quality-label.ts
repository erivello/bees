import { t } from '../../core/i18n';
import type { QualityTier } from '../../domain/quality';

const QUALITY_LABEL_KEYS: Record<QualityTier, string> = {
  high: 'settings.qualityHigh',
  medium: 'settings.qualityMedium',
  low: 'settings.qualityLow',
  minimum: 'settings.qualityMinimum',
};

/** Italian label for a quality tier, from the translation file. */
export function qualityLabel(tier: QualityTier): string {
  return t(QUALITY_LABEL_KEYS[tier]);
}
