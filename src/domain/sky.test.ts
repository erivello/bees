import { describe, expect, it } from 'vitest';
import {
  DEFAULT_SKY_SETTINGS,
  parseHour,
  parseMonth,
  parseSkySettings,
  parseWeather,
  SKY_LATITUDE_DEGREES,
  skyAppearance,
  sunPosition,
  type SkySettings,
} from './sky';

function warmth(hex: number): number {
  return ((hex >> 16) & 0xff) - (hex & 0xff);
}

function length(vector: { x: number; y: number; z: number }): number {
  return Math.hypot(vector.x, vector.y, vector.z);
}

function luminance(hex: number): number {
  const red = (hex >> 16) & 0xff;
  const green = (hex >> 8) & 0xff;
  const blue = hex & 0xff;
  return 0.2126 * red + 0.7152 * green + 0.0722 * blue;
}

describe('sun position', () => {
  it('is due south at solar noon and high in summer', () => {
    const noon = sunPosition({ hour: 12, month: 6, weather: 'sunny' });

    expect(noon.direction.z).toBeGreaterThan(0);
    expect(noon.direction.x).toBeCloseTo(0, 6);
    expect(length(noon.direction)).toBeCloseTo(1, 6);
    expect(noon.altitudeDegrees).toBeGreaterThan(60);
  });

  it('rises east and sets west in the northern hemisphere', () => {
    const morning = sunPosition({ hour: 9, month: 5, weather: 'sunny' });
    const afternoon = sunPosition({ hour: 15, month: 5, weather: 'sunny' });

    expect(morning.direction.x).toBeGreaterThan(0);
    expect(afternoon.direction.x).toBeLessThan(0);
    expect(morning.altitudeDegrees).toBeLessThan(
      sunPosition({ hour: 12, month: 5, weather: 'sunny' }).altitudeDegrees,
    );
  });
});

describe('sky appearance', () => {
  it('lowers, warms and lengthens the sun in the evening than at midday (R6.a)', () => {
    const midday = skyAppearance({ hour: 12, month: 6, weather: 'sunny' });
    const evening = skyAppearance({ hour: 18, month: 6, weather: 'sunny' });

    expect(evening.sunAltitudeDegrees).toBeLessThan(midday.sunAltitudeDegrees);
    expect(evening.sunDirection.y).toBeLessThan(midday.sunDirection.y);
    expect(warmth(evening.sunColorHex)).toBeGreaterThan(warmth(midday.sunColorHex));
    expect(evening.shadowLengthFactor).toBeGreaterThan(midday.shadowLengthFactor);
    expect(evening.sunIntensity).toBeLessThan(midday.sunIntensity);
  });

  it('shows clouds, dimmer and more diffuse light when cloudy (R6.b)', () => {
    const sunny = skyAppearance({ hour: 10, month: 5, weather: 'sunny' });
    const cloudy = skyAppearance({ hour: 10, month: 5, weather: 'cloudy' });
    const rain = skyAppearance({ hour: 10, month: 5, weather: 'rain' });

    expect(cloudy.cloudCoverage).toBeGreaterThan(sunny.cloudCoverage);
    expect(cloudy.sunIntensity).toBeLessThan(sunny.sunIntensity);
    expect(cloudy.hemisphereIntensity / cloudy.sunIntensity).toBeGreaterThan(
      sunny.hemisphereIntensity / sunny.sunIntensity,
    );
    expect(cloudy.exposure).toBeLessThan(sunny.exposure);

    expect(rain.cloudCoverage).toBeGreaterThan(cloudy.cloudCoverage);
    expect(rain.sunIntensity).toBeLessThan(cloudy.sunIntensity);
    expect(rain.exposure).toBeLessThan(cloudy.exposure);
  });

  it('has a lower midday sun in winter than in summer (R6.c)', () => {
    const winter = skyAppearance({ hour: 12, month: 12, weather: 'sunny' });
    const summer = skyAppearance({ hour: 12, month: 6, weather: 'sunny' });

    expect(winter.sunAltitudeDegrees).toBeLessThan(summer.sunAltitudeDegrees);
    expect(winter.sunDirection.y).toBeLessThan(summer.sunDirection.y);
  });

  it('turns the sun off and keeps the night sky dark below the horizon', () => {
    const night = skyAppearance({ hour: 1, month: 12, weather: 'sunny' });
    const day = skyAppearance({ hour: 12, month: 6, weather: 'sunny' });

    expect(night.sunAltitudeDegrees).toBeLessThan(0);
    expect(night.sunIntensity).toBe(0);
    expect(night.sunDiscVisible).toBe(false);
    expect(luminance(night.skyColorHex)).toBeLessThan(luminance(day.skyColorHex));
  });
});

describe('sky settings defaults and parsing', () => {
  it('opens in May, sunny, at 10:00 on a first visit', () => {
    expect(DEFAULT_SKY_SETTINGS).toEqual({ hour: 10, month: 5, weather: 'sunny' });
    expect(SKY_LATITUDE_DEGREES).toBe(45);
  });

  it('accepts valid hours, months and weathers', () => {
    expect(parseHour(0)).toBe(0);
    expect(parseHour(23)).toBe(23);
    expect(parseMonth(1)).toBe(1);
    expect(parseMonth(12)).toBe(12);
    expect(parseWeather('rain')).toBe('rain');
  });

  it('rejects out-of-range hours, months and unknown weather', () => {
    expect(parseHour(24)).toBeNull();
    expect(parseHour(-1)).toBeNull();
    expect(parseHour(10.5)).toBeNull();
    expect(parseMonth(0)).toBeNull();
    expect(parseMonth(13)).toBeNull();
    expect(parseMonth('5')).toBeNull();
    expect(parseWeather('storm')).toBeNull();
  });

  it('parses a complete stored choice and rejects partial or garbage ones', () => {
    const stored: SkySettings = { hour: 18, month: 12, weather: 'cloudy' };
    expect(parseSkySettings(stored)).toEqual(stored);
    expect(parseSkySettings({ hour: 18, month: 12 })).toBeNull();
    expect(parseSkySettings({ hour: 18, month: 12, weather: 'storm' })).toBeNull();
    expect(parseSkySettings(null)).toBeNull();
    expect(parseSkySettings('10:00')).toBeNull();
  });
});
