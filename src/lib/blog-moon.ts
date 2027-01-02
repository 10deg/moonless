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

type Section = 'blog' | 'works';
const sessionViews = new Map<Section, string>();

export function saveMoonView(view: string, section: Section = 'blog') {
  try {
    localStorage.setItem(`moonless:${section}-moon`, view);
    sessionViews.delete(section);
  } catch {
    // The selection still follows the reader through Astro navigation.
    sessionViews.set(section, view);
  }
}

export function readMoonView(section: Section = 'blog', shuffle = false) {
  let saved = sessionViews.get(section);
  if (!saved) {
    try {
      saved = localStorage.getItem(`moonless:${section}-moon`) ?? undefined;
    } catch {
      // Start with the default view when storage is unavailable.
    }
  }
  const [side, name, legacy] = saved?.split('/') ?? [];
  const hemisphere = side === 'north' ? 'north' : 'south';
  const previous = phases.find((item) => item === name);
  const phase = shuffle ? drawAnother(phases, previous) : (previous ?? defaultPhase);
  // Older preferences included the new Moon or a third size setting.
  if (shuffle || name === 'new' || legacy) saveMoonView(hemisphere + '/' + phase, section);
  return { hemisphere, phase } as const;
}

export function drawAnother<T extends string>(items: readonly T[], previous?: string) {
  if (items.length < 2) return items[0];
  const choices = items.filter((item) => item !== previous);
  return choices[Math.floor(Math.random() * choices.length)];
}
