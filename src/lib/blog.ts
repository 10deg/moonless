import { getCollection, type CollectionEntry } from 'astro:content';

// The old page and its share image for 1964 used the section name as the slug.
export function legacyPoemSlug(id: string) {
  return id === '1964' ? '抄诗' : id;
}

// Ties follow the reading order, keeping related collections together.
export function blogTags(posts: CollectionEntry<'blog'>[]) {
  const counts = new Map<string, number>();
  for (const { data } of posts) {
    for (const tag of data.tags) counts.set(tag, (counts.get(tag) ?? 0) + 1);
  }
  return [...counts.keys()].sort((a, b) => counts.get(b)! - counts.get(a)!);
}

// The archive, tag pages and RSS all follow the author's reading order.
export async function getPublishedPosts() {
  const posts = await getCollection('blog', ({ data }) => !data.draft);
  return posts.sort(
    (a, b) =>
      (a.data.order ?? Number.MAX_SAFE_INTEGER) - (b.data.order ?? Number.MAX_SAFE_INTEGER) ||
      a.id.localeCompare(b.id),
  );
}
