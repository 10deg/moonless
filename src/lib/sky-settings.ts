export const ranges = {
  magnitude: { min: 3, max: 6.5, step: 0.1 },
  spikeLength: { min: 0, max: 200, step: 5 },
  starSize: { min: 50, max: 150, step: 5 },
  density: { min: 25, max: 200, step: 5 },
  speed: { min: 25, max: 200, step: 5 },
  length: { min: 25, max: 200, step: 5 },
};

export const defaults = {
  magnitude: ranges.magnitude.max,
  lines: false,
  labels: false,
  spikeLength: 100,
  starSize: 100,
  twinkle: true,
  milkyWay: true,
  density: 100,
  speed: 100,
  length: 100,
};

type Settings = typeof defaults;

// A sparser sky gets slightly larger points, independent of spike length.
export function starScale({ magnitude, starSize }: Pick<Settings, 'magnitude' | 'starSize'>) {
  return (starSize / 100) * (1 + (ranges.magnitude.max - magnitude) * 0.04);
}

export function parseSettings(value: unknown): Settings {
  const result = { ...defaults };
  if (!value || typeof value !== 'object') return result;
  const candidate = value as Partial<Settings>;
  for (const name of ['lines', 'labels', 'twinkle', 'milkyWay'] as const) {
    if (typeof candidate[name] === 'boolean') result[name] = candidate[name];
  }
  for (const name of Object.keys(ranges) as (keyof typeof ranges)[]) {
    const n = candidate[name];
    const { min, max, step } = ranges[name];
    if (
      typeof n === 'number' &&
      n >= min &&
      n <= max &&
      Math.abs(n - Math.round(n / step) * step) < 1e-8
    ) {
      result[name] = n;
    }
  }
  return result;
}

// Astro navigation keeps this module alive. A full reload starts from defaults.
export let settings = { ...defaults };

export function updateSettings(change: Partial<Settings>) {
  settings = parseSettings({ ...settings, ...change });
  window.dispatchEvent(new Event('skysettingschange'));
}
