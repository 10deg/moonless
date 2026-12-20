export const ranges = {
  magnitude: { min: 3, max: 6.5, step: 0.1 },
  density: { min: 25, max: 200, step: 5 },
  speed: { min: 25, max: 200, step: 5 },
  length: { min: 25, max: 200, step: 5 },
};

export const defaults = {
  magnitude: ranges.magnitude.max,
  lines: false,
  spikes: true,
  twinkle: true,
  density: 100,
  speed: 100,
  length: 100,
};

type Settings = typeof defaults;
const key = 'moonless:sky:v1';

export function parseSettings(value: unknown): Settings {
  const result = { ...defaults };
  if (!value || typeof value !== 'object') return result;
  const saved = value as Partial<Settings>;
  for (const name of ['lines', 'spikes', 'twinkle'] as const) {
    if (typeof saved[name] === 'boolean') result[name] = saved[name];
  }
  for (const name of Object.keys(ranges) as (keyof typeof ranges)[]) {
    const n = saved[name];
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

function load() {
  try {
    return parseSettings(JSON.parse(localStorage.getItem(key) ?? 'null'));
  } catch {
    return { ...defaults };
  }
}

// The view direction is deliberately separate from persistent display options.
export let settings = typeof window === 'undefined' ? { ...defaults } : load();

export function updateSettings(change: Partial<Settings>) {
  settings = parseSettings({ ...settings, ...change });
  try {
    localStorage.setItem(key, JSON.stringify(settings));
  } catch {
    // Keep the in-memory settings when storage is unavailable.
  }
  window.dispatchEvent(new Event('skysettingschange'));
}
