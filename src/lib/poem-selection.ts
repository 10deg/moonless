// A fresh visit draws a different poem. Back and Forward reopen the one being read.
export function choosePoem(ids: readonly string[], previous?: string, saved?: string) {
  if (saved && ids.includes(saved)) return saved;
  if (ids.length < 2) return ids[0];
  const choices = ids.filter((id) => id !== previous);
  return choices[Math.floor(Math.random() * choices.length)];
}
