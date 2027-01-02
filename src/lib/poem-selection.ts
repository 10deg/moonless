import { phases, drawAnother } from './blog-moon.ts';

// Only restore the phase if the poem from that history entry is still published.
export function chooseReading(
  ids: readonly string[],
  previous?: string,
  previousPhase?: string,
  saved?: { poem?: string; poemPhase?: string },
) {
  if (!ids.length) return;
  const restored = saved?.poem && ids.includes(saved.poem) ? saved : undefined;
  return {
    poem: restored?.poem ?? drawAnother(ids, previous),
    poemPhase:
      phases.find((phase) => phase === restored?.poemPhase) ?? drawAnother(phases, previousPhase),
  };
}
