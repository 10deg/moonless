// @ts-check
import { defineConfig } from 'astro/config';
import mdx from '@astrojs/mdx';
import sitemap from '@astrojs/sitemap';
import { unified } from '@astrojs/markdown-remark';
import { remarkReadingTime, remarkVerseExcerpt } from './remark-reading-time.mjs';

// https://astro.build/config
export default defineConfig({
  // GitHub Pages project site: the user/org domain is `site`, the repository
  // name is `base`. Keep both in sync if the repository is ever renamed.
  site: 'https://10deg.github.io',
  base: '/moonless',
  integrations: [mdx(), sitemap()],
  markdown: {
    processor: unified({
      remarkPlugins: [remarkReadingTime, remarkVerseExcerpt],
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
