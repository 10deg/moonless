import { phases } from './blog-moon.ts';

function draw<T extends string>(items: readonly T[], previous?: string) {
  if (items.length < 2) return items[0];
  const choices = items.filter((item) => item !== previous);
  return choices[Math.floor(Math.random() * choices.length)];
}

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
    poem: restored?.poem ?? draw(ids, previous),
    poemPhase: phases.find((phase) => phase === restored?.poemPhase) ?? draw(phases, previousPhase),
  };
}
