// @ts-check
import { defineConfig } from 'astro/config';
import mdx from '@astrojs/mdx';
import sitemap from '@astrojs/sitemap';
import { unified } from '@astrojs/markdown-remark';
import { remarkReadingTime } from './remark-reading-time.mjs';
import { rehypeVerse } from './rehype-verse.mjs';

const base = '/moonless';
const poems = `${base}/poems/`;

// https://astro.build/config
export default defineConfig({
  // GitHub Pages project site: the user/org domain is `site`, the repository
  // name is `base`. Keep both in sync if the repository is ever renamed.
  site: 'https://10deg.github.io',
  base,
  // The former Blog entry points and retired tags still work on GitHub Pages.
  redirects: {
    '/blog': poems,
    '/blog/all': poems,
    '/blog/2': poems,
    '/blog/tags/抄诗/2': poems,
    '/blog/tags/抄诗': poems,
    '/blog/tags/Jorge Luis Borges': poems,
    '/poems/抄诗': `${base}/poems/1964/`,
  },
  integrations: [
    mdx(),
    // The generated /blog/[slug] pages exist only to forward old bookmarks.
    sitemap({
      filter: (page) => {
        const path = new URL(page).pathname;
        return !path.startsWith(`${base}/blog/`) && path !== `${poems}all/`;
      },
    }),
  ],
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
