// English UI dictionary — the reference translation.
//
// **Scope: UI chrome only.** Navigation, pagination, section labels, button and
// link labels, aria labels, generated strings, and the theme-owned 404 page.
// Placeholder prose on the home and about pages is *not* here: it lives in the
// `.astro` files, where you would edit it anyway. Keeping the split means a new
// locale is ~60 short strings rather than a rewrite of the demo copy.
//
// This file also defines the *shape* every other dictionary must match, so add
// a key here first, then to each locale under `src/i18n/`. Keys are flat and
// dotted; `{name}` placeholders are filled in by `t()`.
//
// The comment fallback accepts a theme-authored link rendered with `set:html`.
//
// Note: values are deliberately *not* `as const` — widening them to `string`
// is what lets other locales satisfy `UIStrings`.

export const en = {
  // Header, footer, and other chrome
  'nav.home': 'Home',
  'nav.about': 'About',
  'nav.works': 'Works',
  'nav.blog': 'Blog',
  'nav.photos': 'Photos',
  'nav.pieces': 'Pieces',
  'nav.search': 'Search',
  'nav.label': 'Main navigation',
  'nav.brandHome': '{site} home',
  'theme.toggle': 'Switch between starry sky and rainy night',
  'theme.stars': 'Starry sky',
  'theme.rain': 'Rainy night',
  'theme.toStars': 'Switch to starry sky',
  'theme.toRain': 'Switch to rainy night',
  'footer.notes': 'Notes',
  'social.label': 'Social links',

  // Pagination
  'pagination.label': 'Pagination',
  'pagination.newer': 'Newer',
  'pagination.older': 'Older',
  'pagination.status': 'Page {current} of {total}',

  // Home — labels and links only; the page's own copy lives in index.astro
  'home.allWorks': 'All works',
  'home.worksEmpty': 'No works yet.',
  'home.allPosts': 'All posts',
  'home.postsEmpty': 'No notes yet.',

  // Blog index
  'blog.title': 'Blog',
  'blog.titlePaged': 'Blog · Page {page}',
  'blog.empty': 'No posts yet.',
  'blog.tagsNavLabel': 'Blog tags',

  // Tag archive — every string here is generated from the tag, so it stays
  // in the dictionary even though it reads like page copy.
  'tag.title': 'Posts tagged “{tag}”',
  'tag.titlePaged': 'Posts tagged “{tag}” · Page {page}',
  'tag.description': 'Blog posts tagged {tag} on {site}.',
  'tag.allPosts': 'All posts',

  // Blog post
  'post.readingTime': '{minutes} min read',
  'post.tocLabel': 'Table of contents',
  'post.contentsEyebrow': 'Contents',
  'post.adjacentLabel': 'Adjacent posts',
  'post.previous': 'Previous',
  'post.next': 'Next',
  'post.relatedEyebrow': 'Related',
  'post.breadcrumbHome': 'Home',
  'post.breadcrumbBlog': 'Blog',

  // Comments (rendered only when GISCUS.enabled)
  'comments.eyebrow': 'Comments',
  // `{link}` is a whole anchor element, built in Comments.astro — a translation
  // decides where in the sentence it lands, and the URL never has to be
  // interpolated into the dictionary value.
  'comments.failed': 'Comments could not be loaded. Read the thread on {link}.',
  'comments.failedLink': 'GitHub Discussions ↗',
  'comments.noscript': 'Comments require JavaScript. They are hosted on GitHub Discussions.',

  // Works
  'works.title': 'Works',
  'works.empty': 'No works yet.',
  'work.visit': 'Visit project',
  'work.repository': 'View repository',

  'photos.title': 'Photos',
  'photos.empty': 'No photos yet.',
  'pieces.title': 'Pieces',
  'pieces.empty': 'No pieces yet.',

  // About — section labels only; the biography copy lives in about/index.astro
  'about.title': 'About',

  // Search
  'search.title': 'Search',
  'search.fallback': 'Search is temporarily unavailable.',
  'search.noscript': 'Search requires JavaScript.',

  // 404 — a theme-owned page, so its copy belongs here
  'notFound.title': 'Page not found',
  'notFound.description': 'The page you were looking for does not exist.',
  'notFound.eyebrow': '404 — Not found',
  'notFound.heading': 'This page does not exist.',
  'notFound.lead':
    'The address may have changed, or it never existed. Use one of the links below to get back on track.',
  'notFound.linksLabel': 'Recovery links',
  'notFound.home': 'Back home',
  'notFound.blog': 'Read the blog',
  'notFound.works': 'Browse works',
};

/** The shape every dictionary must implement. */
export type UIStrings = typeof en;

/** Every valid translation key. */
export type UIKey = keyof UIStrings;
