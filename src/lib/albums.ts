import type { CollectionEntry } from 'astro:content';
import { posix } from 'node:path';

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

// A folder supplies the album URL. Numbered filenames keep a series in reading
// order even when older articles are added later.
export function lunarAlbums(posts: CollectionEntry<'lunar'>[]) {
  const published = posts
    .filter(({ data }) => !data.draft)
    .sort((a, b) => a.id.localeCompare(b.id, 'en', { numeric: true }));
  const groups = Map.groupBy(published, ({ id }) => id.split('/')[0]);
  return Array.from(groups, ([slug, entries]) => ({
    slug,
    title: entries[0].data.album,
    entries,
  }));
}

// Twelve fills complete rows in the two-, three- and four-column layouts.
const lunarPageSize = 12;

export function lunarAlbumPages(posts: CollectionEntry<'lunar'>[]) {
  return lunarAlbums(posts).flatMap(({ slug, title, entries }) => {
    // Paths are relative to /lunar/. Keep numbered article slugs free for posts.
    const paths = Array.from({ length: Math.ceil(entries.length / lunarPageSize) }, (_, i) =>
      i === 0 ? slug : `${slug}/page/${i + 1}`,
    );
    return paths.map((path, index) => ({
      path,
      title,
      total: entries.length,
      index,
      paths,
      entries: entries.slice(index * lunarPageSize, (index + 1) * lunarPageSize),
    }));
  });
}

// Build return links from the rendered article links, including references
// between different albums. A photograph or footnote stays within its article.
export function lunarPosts(posts: CollectionEntry<'lunar'>[]) {
  const articles = lunarAlbumPages(posts).flatMap(({ path, entries }) =>
    entries.map((entry) => ({ entry, albumPath: path })),
  );
  const links = articles.map(({ entry: { id, data } }) => ({
    id,
    title: data.cardTitle ?? data.title,
  }));
  type Link = (typeof links)[number];
  const incoming = new Map(links.map(({ id }) => [id, new Set<Link>()]));
  for (const [i, { entry }] of articles.entries()) {
    const html = entry.rendered?.html ?? '';
    for (const [, href] of html.matchAll(/<a\b[^>]*\bhref="(\.\.\/[^"?#]+)/g)) {
      const target = posix.join(entry.id, href).replace(/\/$/, '');
      if (target !== entry.id) incoming.get(target)?.add(links[i]);
    }
  }

  return articles.map(({ entry, albumPath }, i) => {
    const [album, slug] = entry.id.split('/');
    const neighbor = (link?: Link) => (link?.id.startsWith(`${album}/`) ? link : undefined);
    const previous = neighbor(links[i - 1]);
    const next = neighbor(links[i + 1]);
    const related = [...incoming.get(entry.id)!].filter(
      (link) => link !== previous && link !== next,
    );
    return { params: { album, slug }, props: { entry, albumPath, previous, next, related } };
  });
}
