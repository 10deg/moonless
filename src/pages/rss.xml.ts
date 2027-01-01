import rss from '@astrojs/rss';
import { getPublishedPosts } from '../lib/blog';
import type { APIContext } from 'astro';
import { withBase } from '../lib/url';
import { SITE } from '../consts';
import { locale } from '../i18n';

export async function GET(context: APIContext) {
  const posts = await getPublishedPosts();

  return rss({
    title: SITE.title,
    description: SITE.rssDescription,
    site: new URL(withBase('/poems/'), context.site ?? context.url),
    // Feed readers use <language> to pick a reading direction and hyphenation.
    customData: `<language>${locale}</language>`,
    items: posts.map((post) => ({
      title: post.data.title,
      description: post.data.description,
      link: withBase(`/poems/${post.id}/`),
      categories: post.data.tags,
    })),
  });
}
