export type Theme = 'stars' | 'rain';

export const weatherKey = 'moonless:shanghai';
export const refreshInterval = 15 * 60_000;
export const maxAge = 60 * 60_000;
export const retryInterval = 5 * 60_000;

// A fixed city centre, never the visitor's location. Request liquid precipitation
// separately because the combined precipitation field also includes snow.
const endpoint =
  'https://api.open-meteo.com/v1/forecast?latitude=31.2304&longitude=121.4737&current=rain,showers,weather_code&timezone=Asia%2FShanghai';

export interface Weather {
  theme: Theme;
  checkedAt: number;
}

export function usableWeather(value: unknown, now: number): value is Weather {
  if (!value || typeof value !== 'object') return false;
  const { theme, checkedAt } = value as Partial<Weather>;
  return (
    (theme === 'stars' || theme === 'rain') &&
    typeof checkedAt === 'number' &&
    checkedAt <= now &&
    now - checkedAt < maxAge
  );
}

// Open-Meteo WMO codes for drizzle, rain, showers and thunderstorms.
// A drizzle code can accompany a rounded accumulation of 0.0 mm.
const wetCodes = new Set([51, 53, 55, 56, 57, 61, 63, 65, 66, 67, 80, 81, 82, 95, 96, 97, 99]);

export function weatherTheme(current: unknown): Theme {
  if (!current || typeof current !== 'object') throw new Error('Missing current weather');
  const { rain, showers, weather_code: code } = current as Record<string, number>;
  if (
    !Number.isInteger(code) ||
    code < 0 ||
    code > 99 ||
    !Number.isFinite(rain) ||
    rain < 0 ||
    !Number.isFinite(showers) ||
    showers < 0
  )
    throw new Error('Invalid precipitation data');
  return rain > 0 || showers > 0 || wetCodes.has(code) ? 'rain' : 'stars';
}

export async function shanghaiWeather(signal: AbortSignal): Promise<Weather> {
  const response = await fetch(endpoint, {
    signal,
    referrerPolicy: 'no-referrer',
    credentials: 'omit',
    cache: 'no-store',
  });
  if (!response.ok) throw new Error('Weather service unavailable');
  const { current } = await response.json();
  return { theme: weatherTheme(current), checkedAt: Date.now() };
}
