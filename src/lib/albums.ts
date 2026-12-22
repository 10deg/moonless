import type { CollectionEntry } from 'astro:content';

// Keep Unicode titles readable while escaping path separators and URL punctuation.
function albumSlug(title: string) {
  return title.replace(/[^\p{L}\p{N}_-]/gu, (c) => `~${c.codePointAt(0)!.toString(16)}~`);
}

export function photoAlbums(photos: CollectionEntry<'photos'>[], unfiled: string) {
  const published = photos
    .filter(({ data }) => !data.draft)
    .sort(
      (a, b) =>
        b.data.publishDate.valueOf() - a.data.publishDate.valueOf() || a.id.localeCompare(b.id),
    );
  // Group after sorting so the most recently updated album comes first.
  const groups = Map.groupBy(published, ({ data }) => data.album || unfiled);
  return Array.from(groups, ([title, entries]) => ({ title, slug: albumSlug(title), entries }));
}
