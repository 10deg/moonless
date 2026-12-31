export const phases = [
  'waxing-crescent',
  'first-quarter',
  'waxing-gibbous',
  'full',
  'waning-gibbous',
  'last-quarter',
  'waning-crescent',
] as const;
export const defaultPhase = 'waxing-gibbous';

const storageKey = 'moonless:blog-moon';
let sessionView: string | null = null;

export function saveMoonView(view: string) {
  try {
    localStorage.setItem(storageKey, view);
    sessionView = null;
  } catch {
    // The selection still follows the reader through Astro navigation.
    sessionView = view;
  }
}

export function readMoonView() {
  let saved = sessionView;
  if (!saved) {
    try {
      saved = localStorage.getItem(storageKey);
    } catch {
      // Start with the default view when storage is unavailable.
    }
  }
  const [side, name, legacy] = saved?.split('/') ?? [];
  const hemisphere = side === 'north' ? 'north' : 'south';
  const phase = phases.find((item) => item === name) ?? defaultPhase;
  // Older preferences included the new Moon or a third size setting.
  if (name === 'new' || legacy) saveMoonView(hemisphere + '/' + phase);
  return { hemisphere, phase } as const;
}
