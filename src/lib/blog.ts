import { getCollection } from 'astro:content';

// Keep same-day posts in the same reading order in blog lists and RSS.
export async function getPublishedPosts() {
  const posts = await getCollection('blog', ({ data }) => !data.draft);
  return posts.sort(
    (a, b) =>
      b.data.publishDate.valueOf() - a.data.publishDate.valueOf() ||
      (a.data.order ?? Number.MAX_SAFE_INTEGER) - (b.data.order ?? Number.MAX_SAFE_INTEGER) ||
      a.id.localeCompare(b.id),
  );
}
