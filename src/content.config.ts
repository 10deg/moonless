import { defineCollection } from 'astro:content';
import { glob } from 'astro/loaders';
import { z } from 'astro/zod';

// Astro 7 Content Layer API: each collection declares a `loader`.
// Authors add Markdown/MDX files under the `base` directories below.
const home = defineCollection({
  loader: glob({ pattern: 'index.md', base: './src/content/home' }),
  schema: z.object({
    title: z.string().trim().optional(),
    byline: z.string().trim().optional(),
    date: z.coerce.date().nullish(),
    location: z.string().trim().optional(),
  }),
});

const workLink = z.union([z.url(), z.string().regex(/^\/[\w-]+(?:\/[\w-]+)*\/$/)]);
const works = defineCollection({
  loader: glob({ pattern: '**/[^_]*.{md,mdx}', base: './src/content/works' }),
  schema: ({ image }) =>
    z.object({
      title: z.string(),
      description: z.string().default(''),
      draft: z.boolean().default(false),
      tech: z.array(z.string()).default([]),
      parents: z.array(z.string().trim().min(1)).default([]),
      relation: z.enum(['branch', 'derived']).default('derived'),
      peers: z.array(z.string().trim().min(1)).default([]),
      link: workLink.optional(),
      linkLabel: z.string().trim().min(1).optional(),
      linkStyle: z.enum(['calendar', 'map', 'offline']).optional(),
      linkPreview: image().optional(),
      additionalLinks: z
        .array(
          z.object({
            href: workLink,
            label: z.string().trim().min(1),
            preview: image().optional(),
          }),
        )
        .default([]),
      repo: z.url(),
      thumbnail: z.union([image(), z.array(image()).length(4)]).optional(),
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
      order: z.number().int().optional(),
      tags: z.array(z.string()).default([]),
      byline: z.string().optional(),
      location: z.string().optional(),
      lang: z.string().optional(),
      description: z.string(),
      draft: z.boolean().default(false),
      heroImage: image().optional(),
    }),
});

const lunar = defineCollection({
  loader: glob({ pattern: '*/[^_]*.{md,mdx}', base: './src/content/lunar' }),
  schema: ({ image }) =>
    z
      .object({
        album: z.string().trim().min(1),
        albumCover: image().optional(),
        title: z.string().trim().min(1),
        cardTitle: z.string().trim().min(1).optional(),
        publishDate: z.coerce.date(),
        draft: z.boolean().default(false),
        source: z.object({ author: z.string(), url: z.url() }).optional(),
        panorama: z.tuple([z.number().int().positive(), z.number().int().positive()]).optional(),
        photos: z
          .array(
            z.object({
              src: image(),
              alt: z.string().trim().min(1),
            }),
          )
          .min(1),
      })
      .refine(
        ({ photos, panorama }) =>
          !panorama ||
          (panorama[0] !== panorama[1] && panorama.every((number) => number <= photos.length)),
        'A panorama needs two distinct photo numbers from this article.',
      ),
});

const photos = defineCollection({
  loader: glob({ pattern: '**/[^_]*.{md,mdx}', base: './src/content/photos' }),
  schema: ({ image }) =>
    z.object({
      photo: image(),
      alt: z.string().trim().min(1),
      album: z.string().trim().optional(),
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

const about = defineCollection({
  loader: glob({ pattern: 'index.md', base: './src/content/about' }),
  schema: z.object({
    title: z.string().trim().min(1),
    links: z
      .array(
        z.object({
          label: z.string().trim().min(1),
          href: z.url({ protocol: /^https?$/ }),
        }),
      )
      .default([]),
  }),
});

export const collections = { home, works, blog, lunar, photos, pieces, about };
