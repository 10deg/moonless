import { defineCollection } from 'astro:content';
import { glob } from 'astro/loaders';
import { z } from 'astro/zod';

// Astro 7 Content Layer API: each collection declares a `loader`.
// Authors add Markdown/MDX files under the `base` directories below.
const works = defineCollection({
  loader: glob({ pattern: '**/[^_]*.{md,mdx}', base: './src/content/works' }),
  schema: ({ image }) =>
    z.object({
      title: z.string(),
      description: z.string(),
      tech: z.array(z.string()),
      link: z.string().url().optional(),
      repo: z.string().url().optional(),
      thumbnail: image().optional(),
      order: z.number().optional(),
      publishDate: z.coerce.date(),
    }),
});

const blog = defineCollection({
  loader: glob({ pattern: '**/[^_]*.{md,mdx}', base: './src/content/blog' }),
  schema: ({ image }) =>
    z.object({
      title: z.string(),
      publishDate: z.coerce.date(),
      tags: z.array(z.string()).default([]),
      description: z.string(),
      draft: z.boolean().default(false),
      heroImage: image().optional(),
    }),
});

const photos = defineCollection({
  loader: glob({ pattern: '**/[^_]*.{md,mdx}', base: './src/content/photos' }),
  schema: ({ image }) =>
    z.object({
      photo: image(),
      alt: z.string().trim().min(1),
      title: z.string().optional(),
      publishDate: z.coerce.date(),
      takenOn: z.coerce.date().optional(),
      location: z.string().optional(),
      camera: z.string().optional(),
      settings: z.string().optional(),
      draft: z.boolean().default(false),
    }),
});

const pieces = defineCollection({
  loader: glob({ pattern: '**/[^_]*.{md,mdx}', base: './src/content/pieces' }),
  schema: z.object({
    title: z.string().optional(),
    publishDate: z.coerce.date().optional(),
    order: z.number().optional(),
    align: z.enum(['start', 'center', 'end']).optional(),
    offset: z.number().min(0).max(48).optional(),
    draft: z.boolean().default(false),
  }),
});

export const collections = { works, blog, photos, pieces };
