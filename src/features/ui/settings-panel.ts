import { t } from '../../core/i18n';
import { parseQualityTier, QUALITY_TIERS, type QualityTier } from '../../domain/quality';
import {
  MONTHS,
  parseHour,
  parseMonth,
  parseWeather,
  WEATHERS,
  type Month,
  type SkySettings,
  type Weather,
} from '../../domain/sky';
import { qualityLabel } from './quality-label';

const MONTH_LABEL_KEYS: Record<Month, string> = {
  1: 'settings.monthJanuary',
  2: 'settings.monthFebruary',
  3: 'settings.monthMarch',
  4: 'settings.monthApril',
  5: 'settings.monthMay',
  6: 'settings.monthJune',
  7: 'settings.monthJuly',
  8: 'settings.monthAugust',
  9: 'settings.monthSeptember',
  10: 'settings.monthOctober',
  11: 'settings.monthNovember',
  12: 'settings.monthDecember',
};

const WEATHER_LABEL_KEYS: Record<Weather, string> = {
  sunny: 'settings.weatherSunny',
  cloudy: 'settings.weatherCloudy',
  rain: 'settings.weatherRain',
};

export interface SettingsPanelOptions {
  /** The tier the app is currently using. */
  readonly tier: QualityTier;
  /** The hour, month and weather the scene is currently showing. */
  readonly sky: SkySettings;
  /** Called when the user picks another tier. */
  onChange(tier: QualityTier): void;
  /** Called when the user changes the hour, month or weather. */
  onSkyChange(settings: SkySettings): void;
  /** Whether the panel starts open, or folded down to its title. */
  readonly open: boolean;
  /** Called when the user opens or closes the panel. */
  onOpenChange(open: boolean): void;
}

function formatHour(hour: number): string {
  return `${String(hour).padStart(2, '0')}:00`;
}

function createField(text: string): { field: HTMLLabelElement; select: HTMLSelectElement } {
  const field = document.createElement('label');
  field.className = 'settings-panel__label';
  field.textContent = text;

  const select = document.createElement('select');
  select.className = 'settings-panel__select';
  field.append(select);

  return { field, select };
}

function addOption(select: HTMLSelectElement, value: string, text: string): void {
  const option = document.createElement('option');
  option.value = value;
  option.textContent = text;
  select.append(option);
}

/**
 * Settings panel above the 3D scene: quality tier plus the hour, month and
 * weather that drive the procedural sky and sun. All text comes from the
 * translation file; a choice updates the scene without reloading and is
 * remembered by the app between visits. Its title is a button that folds the
 * panel down, so on a phone it does not cover the frame controls (SPEC §9).
 */
export function createSettingsPanel(root: HTMLElement, options: SettingsPanelOptions): HTMLElement {
  const panel = document.createElement('section');
  panel.className = 'settings-panel';
  panel.setAttribute('aria-label', t('settings.title'));

  const heading = document.createElement('h2');
  const toggle = document.createElement('button');
  toggle.type = 'button';
  toggle.className = 'settings-panel__toggle';
  toggle.textContent = t('settings.title');
  heading.append(toggle);

  const body = document.createElement('div');
  body.className = 'settings-panel__body';
  body.id = 'settings-panel-body';
  toggle.setAttribute('aria-controls', body.id);

  const setOpen = (open: boolean): void => {
    body.hidden = !open;
    toggle.setAttribute('aria-expanded', String(open));
    panel.classList.toggle('settings-panel--closed', !open);
  };
  setOpen(options.open);
  toggle.addEventListener('click', () => {
    const open = body.hidden;
    setOpen(open);
    options.onOpenChange(open);
  });

  const { field: qualityField, select: qualitySelect } = createField(t('settings.quality'));
  for (const tier of QUALITY_TIERS) {
    addOption(qualitySelect, tier, qualityLabel(tier));
  }
  qualitySelect.value = options.tier;
  qualitySelect.addEventListener('change', () => {
    const tier = parseQualityTier(qualitySelect.value);
    if (tier !== null) {
      options.onChange(tier);
    }
  });

  const { field: hourField, select: hourSelect } = createField(t('settings.hour'));
  for (let hour = 0; hour < 24; hour += 1) {
    addOption(hourSelect, String(hour), formatHour(hour));
  }

  const { field: monthField, select: monthSelect } = createField(t('settings.month'));
  for (const month of MONTHS) {
    addOption(monthSelect, String(month), t(MONTH_LABEL_KEYS[month]));
  }

  const { field: weatherField, select: weatherSelect } = createField(t('settings.weather'));
  for (const weather of WEATHERS) {
    addOption(weatherSelect, weather, t(WEATHER_LABEL_KEYS[weather]));
  }

  hourSelect.value = String(options.sky.hour);
  monthSelect.value = String(options.sky.month);
  weatherSelect.value = options.sky.weather;

  const emitSkyChange = (): void => {
    const hour = parseHour(Number(hourSelect.value));
    const month = parseMonth(Number(monthSelect.value));
    const weather = parseWeather(weatherSelect.value);

    if (hour !== null && month !== null && weather !== null) {
      options.onSkyChange({ hour, month, weather });
    }
  };

  hourSelect.addEventListener('change', emitSkyChange);
  monthSelect.addEventListener('change', emitSkyChange);
  weatherSelect.addEventListener('change', emitSkyChange);

  body.append(qualityField, hourField, monthField, weatherField);
  panel.append(heading, body);
  root.append(panel);

  return panel;
}
