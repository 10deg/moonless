// @ts-check
import { defineConfig } from 'astro/config';
import mdx from '@astrojs/mdx';
import sitemap from '@astrojs/sitemap';
import { unified } from '@astrojs/markdown-remark';
import { remarkReadingTime } from './remark-reading-time.mjs';
import { rehypeVerse } from './rehype-verse.mjs';

const base = '/moonless';

// https://astro.build/config
export default defineConfig({
  // GitHub Pages project site: the user/org domain is `site`, the repository
  // name is `base`. Keep both in sync if the repository is ever renamed.
  site: 'https://10deg.github.io',
  base,
  // Bookmarks for the old pages and retired tags lead to the complete collection.
  redirects: {
    '/blog/2': `${base}/blog/all/`,
    '/blog/tags/抄诗/2': `${base}/blog/all/`,
    '/blog/tags/抄诗': `${base}/blog/all/`,
    '/blog/tags/Jorge Luis Borges': `${base}/blog/all/`,
  },
  integrations: [mdx(), sitemap()],
  markdown: {
    processor: unified({
      remarkPlugins: [remarkReadingTime],
      rehypePlugins: [rehypeVerse],
    }),
    // Dual Shiki themes; `defaultColor: false` emits CSS variables
    // (--shiki-light / --shiki-dark) so global.css can switch with the theme.
    shikiConfig: {
      themes: {
        light: 'github-light',
        dark: 'github-dark',
      },
      defaultColor: false,
      wrap: true,
    },
  },
});
