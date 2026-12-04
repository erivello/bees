/**
 * Sky, sun and weather for the apiary (SPEC §7.2). The sun is placed at a fixed
 * latitude in northern Italy, so its height and direction follow the chosen
 * hour and month. This module is pure and free of Three.js and DOM: the
 * rendering layer only turns these values into lights, sky uniforms and fog.
 */

/** Latitude the sun is calculated at: northern Italy, about 45° N. */
export const SKY_LATITUDE_DEGREES = 45;

/** Months of the year, numbered as people say them. */
export const MONTHS = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12] as const;

export type Month = (typeof MONTHS)[number];

/** Weather choices the settings panel offers. */
export const WEATHERS = ['sunny', 'cloudy', 'rain'] as const;

export type Weather = (typeof WEATHERS)[number];

/** A chosen time of day, month and weather. */
export interface SkySettings {
  /** Hour of the day, from 0 to 23. */
  readonly hour: number;
  readonly month: Month;
  readonly weather: Weather;
}

/** First visit opens in May, sunny, at 10:00 (SPEC §7.2). */
export const DEFAULT_SKY_SETTINGS: SkySettings = {
  hour: 10,
  month: 5,
  weather: 'sunny',
};

/** A direction in scene space, compatible with Three.js `Vector3`. */
export interface Vector3Like {
  readonly x: number;
  readonly y: number;
  readonly z: number;
}

/** Where the sun is at a given hour and month. */
export interface SunPosition {
  /** Height above the horizon in degrees; negative at night. */
  readonly altitudeDegrees: number;
  /** Angle from south, positive towards the west, in degrees. */
  readonly azimuthDegrees: number;
  /** Unit direction from the scene towards the sun. */
  readonly direction: Vector3Like;
}

/** Everything the renderer needs to light and paint one sky. */
export interface SkyAppearance {
  readonly sunDirection: Vector3Like;
  readonly sunAltitudeDegrees: number;
  /** Shadow length per metre of cast height: longer when the sun is low. */
  readonly shadowLengthFactor: number;
  readonly sunColorHex: number;
  readonly sunIntensity: number;
  readonly skyColorHex: number;
  readonly groundColorHex: number;
  readonly hemisphereIntensity: number;
  readonly fogColorHex: number;
  readonly turbidity: number;
  readonly rayleigh: number;
  readonly cloudCoverage: number;
  readonly cloudDensity: number;
  readonly cloudElevation: number;
  readonly sunDiscVisible: boolean;
  /** Tone-mapping exposure: overcast weather is dimmer overall. */
  readonly exposure: number;
}

interface ColorStop {
  readonly value: number;
  readonly hex: number;
}

interface WeatherProfile {
  /** Direct sunlight multiplier on top of the altitude. */
  readonly sunIntensityFactor: number;
  /** Ambient light multiplier: cloudy weather is more diffuse. */
  readonly hemisphereFactor: number;
  /** How much the grey overcast sky replaces the clear sky. */
  readonly skyBlend: number;
  /** How much the ground loses its green in overcast weather. */
  readonly groundBlend: number;
  readonly cloudCoverage: number;
  readonly cloudDensity: number;
  readonly cloudElevation: number;
  readonly turbidity: number;
  readonly rayleigh: number;
  /** Tone-mapping exposure for this weather. */
  readonly exposure: number;
}

const WEATHER_PROFILES: Record<Weather, WeatherProfile> = {
  sunny: {
    sunIntensityFactor: 1,
    hemisphereFactor: 1,
    skyBlend: 0,
    groundBlend: 0,
    cloudCoverage: 0,
    cloudDensity: 0.35,
    cloudElevation: 0.5,
    turbidity: 2.2,
    rayleigh: 1.2,
    exposure: 1.1,
  },
  cloudy: {
    sunIntensityFactor: 0.34,
    hemisphereFactor: 1.22,
    skyBlend: 0.72,
    groundBlend: 0.45,
    cloudCoverage: 0.72,
    cloudDensity: 0.62,
    cloudElevation: 0.38,
    turbidity: 3.5,
    rayleigh: 0.85,
    exposure: 1,
  },
  rain: {
    sunIntensityFactor: 0.18,
    hemisphereFactor: 1.16,
    skyBlend: 0.86,
    groundBlend: 0.6,
    cloudCoverage: 0.94,
    cloudDensity: 0.8,
    cloudElevation: 0.32,
    turbidity: 4.5,
    rayleigh: 0.65,
    exposure: 0.9,
  },
};

/** Strength of the direct sun at the top of a clear summer sky. */
const MAX_SUN_INTENSITY = 3.4;
const NIGHT_HEMISPHERE_INTENSITY = 0.5;
const HEMISPHERE_PER_DAYLIGHT = 0.85;
const MAX_SHADOW_LENGTH = 50;

const CLOUDY_SKY_HEX = 0xb4bec6;
const RAIN_SKY_HEX = 0x8b969f;
const DAY_GROUND_HEX = 0x6f8f4a;
const NIGHT_GROUND_HEX = 0x1c2418;
const OVERCAST_GROUND_HEX = 0x6f7566;

/** Clear-sky colour by sun height, from night through a warm horizon to blue. */
const CLEAR_SKY_STOPS: readonly ColorStop[] = [
  { value: -12, hex: 0x2a3550 },
  { value: 0, hex: 0xd98c5a },
  { value: 8, hex: 0xf0c79a },
  { value: 25, hex: 0xcfe1f0 },
  { value: 50, hex: 0xbcd7ea },
  { value: 75, hex: 0xa9cde8 },
];

/** Sun colour by height: warm near the horizon, white high in the sky. */
const SUN_COLOR_STOPS: readonly ColorStop[] = [
  { value: -12, hex: 0x6e4a35 },
  { value: 0, hex: 0xff8a4f },
  { value: 8, hex: 0xffa766 },
  { value: 20, hex: 0xffcc94 },
  { value: 35, hex: 0xffe7c4 },
  { value: 55, hex: 0xfff5e6 },
  { value: 75, hex: 0xfffdf7 },
];

const DAYS_BEFORE_MONTH: Record<Month, number> = {
  1: 0,
  2: 31,
  3: 59,
  4: 90,
  5: 120,
  6: 151,
  7: 181,
  8: 212,
  9: 243,
  10: 273,
  11: 304,
  12: 334,
};

const DEGREES_TO_RADIANS = Math.PI / 180;
const AXIAL_TILT_DEGREES = 23.44;
const DAYS_PER_YEAR = 365;

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

function clamp01(value: number): number {
  return clamp(value, 0, 1);
}

function lerp(from: number, to: number, amount: number): number {
  return from + (to - from) * amount;
}

function channel(hex: number, shift: number): number {
  return (hex >> shift) & 0xff;
}

function mixHex(from: number, to: number, amount: number): number {
  const t = clamp01(amount);
  const red = Math.round(lerp(channel(from, 16), channel(to, 16), t));
  const green = Math.round(lerp(channel(from, 8), channel(to, 8), t));
  const blue = Math.round(lerp(channel(from, 0), channel(to, 0), t));
  return (red << 16) | (green << 8) | blue;
}

function scaleHex(hex: number, factor: number): number {
  const red = Math.round(clamp(channel(hex, 16) * factor, 0, 255));
  const green = Math.round(clamp(channel(hex, 8) * factor, 0, 255));
  const blue = Math.round(clamp(channel(hex, 0) * factor, 0, 255));
  return (red << 16) | (green << 8) | blue;
}

function interpolateStops(stops: readonly ColorStop[], value: number): number {
  const first = stops[0];
  const last = stops[stops.length - 1];
  if (first === undefined || last === undefined) {
    return 0;
  }
  if (value <= first.value) {
    return first.hex;
  }

  let previous = first;
  for (let index = 1; index < stops.length; index += 1) {
    const stop = stops[index];
    if (stop === undefined) {
      continue;
    }
    if (value <= stop.value) {
      const amount = (value - previous.value) / (stop.value - previous.value);
      return mixHex(previous.hex, stop.hex, amount);
    }
    previous = stop;
  }

  return last.hex;
}

function dayOfYear(month: Month): number {
  // The middle of the month keeps the season representative and deterministic.
  return DAYS_BEFORE_MONTH[month] + 15;
}

/**
 * The sun's height and direction for a chosen hour and month. Uses the
 * declination of the middle of the month and the solar hour angle, which is
 * accurate enough for an educational simulator.
 */
export function sunPosition(
  settings: SkySettings,
  latitudeDegrees: number = SKY_LATITUDE_DEGREES,
): SunPosition {
  const latitude = latitudeDegrees * DEGREES_TO_RADIANS;
  const declination =
    AXIAL_TILT_DEGREES *
    Math.sin(((2 * Math.PI) / DAYS_PER_YEAR) * (284 + dayOfYear(settings.month))) *
    DEGREES_TO_RADIANS;
  const hourAngle = (settings.hour - 12) * 15 * DEGREES_TO_RADIANS;

  const sinAltitude =
    Math.sin(latitude) * Math.sin(declination) +
    Math.cos(latitude) * Math.cos(declination) * Math.cos(hourAngle);
  const altitude = Math.asin(clamp(sinAltitude, -1, 1));

  // Azimuth measured from south, positive towards the west.
  const azimuth = Math.atan2(
    Math.sin(hourAngle),
    Math.cos(hourAngle) * Math.sin(latitude) - Math.tan(declination) * Math.cos(latitude),
  );

  const horizontal = Math.cos(altitude);

  return {
    altitudeDegrees: altitude / DEGREES_TO_RADIANS,
    azimuthDegrees: azimuth / DEGREES_TO_RADIANS,
    direction: {
      // Scene space: +x east, +z south, +y up.
      x: -Math.sin(azimuth) * horizontal,
      y: Math.sin(altitude),
      z: Math.cos(azimuth) * horizontal,
    },
  };
}

function shadowLengthFactor(altitudeDegrees: number): number {
  const tangent = Math.tan(altitudeDegrees * DEGREES_TO_RADIANS);
  return 1 / Math.max(tangent, 1 / MAX_SHADOW_LENGTH);
}

/** The sky, light and cloud values one weather and hour produce. */
export function skyAppearance(settings: SkySettings): SkyAppearance {
  const position = sunPosition(settings);
  const altitude = position.altitudeDegrees;
  const daylight = clamp01(Math.sin(altitude * DEGREES_TO_RADIANS));
  const profile = WEATHER_PROFILES[settings.weather];

  const clearSky = interpolateStops(CLEAR_SKY_STOPS, altitude);
  const overcastSky = scaleHex(
    settings.weather === 'rain' ? RAIN_SKY_HEX : CLOUDY_SKY_HEX,
    0.12 + 0.88 * daylight,
  );
  const skyColor = mixHex(clearSky, overcastSky, profile.skyBlend);

  const dayGround = mixHex(NIGHT_GROUND_HEX, DAY_GROUND_HEX, daylight);
  const groundColor = mixHex(dayGround, OVERCAST_GROUND_HEX, profile.groundBlend);

  return {
    sunDirection: position.direction,
    sunAltitudeDegrees: altitude,
    shadowLengthFactor: shadowLengthFactor(altitude),
    sunColorHex: interpolateStops(SUN_COLOR_STOPS, altitude),
    sunIntensity: MAX_SUN_INTENSITY * daylight * profile.sunIntensityFactor,
    skyColorHex: skyColor,
    groundColorHex: groundColor,
    hemisphereIntensity:
      (NIGHT_HEMISPHERE_INTENSITY + HEMISPHERE_PER_DAYLIGHT * daylight) * profile.hemisphereFactor,
    fogColorHex: skyColor,
    turbidity: profile.turbidity,
    rayleigh: profile.rayleigh,
    cloudCoverage: profile.cloudCoverage,
    cloudDensity: profile.cloudDensity,
    cloudElevation: profile.cloudElevation,
    sunDiscVisible: altitude > 0,
    exposure: profile.exposure,
  };
}

/** Whether a value is a whole hour from 0 to 23. */
export function isHour(value: unknown): value is number {
  return typeof value === 'number' && Number.isInteger(value) && value >= 0 && value <= 23;
}

/** Parses a whole hour, returning `null` when it is out of range. */
export function parseHour(value: unknown): number | null {
  return isHour(value) ? value : null;
}

/** Parses a month number, returning `null` when it is not 1–12. */
export function parseMonth(value: unknown): Month | null {
  if (typeof value !== 'number' || !Number.isInteger(value)) {
    return null;
  }
  return (MONTHS as readonly number[]).includes(value) ? (value as Month) : null;
}

/** Parses a weather value, returning `null` when it is unknown. */
export function parseWeather(value: unknown): Weather | null {
  return typeof value === 'string' && (WEATHERS as readonly string[]).includes(value)
    ? (value as Weather)
    : null;
}

/**
 * Parses a value read from storage or the panel. Returns `null` unless every
 * field is present and valid, so callers fall back to the defaults.
 */
export function parseSkySettings(value: unknown): SkySettings | null {
  if (typeof value !== 'object' || value === null) {
    return null;
  }

  const record = value as Record<string, unknown>;
  const hour = isHour(record.hour) ? record.hour : null;
  const month = parseMonth(record.month);
  const weather = parseWeather(record.weather);

  if (hour === null || month === null || weather === null) {
    return null;
  }

  return { hour, month, weather };
}
