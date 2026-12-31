// English UI dictionary — the reference translation.
//
// **Scope: UI chrome only.** Navigation, pagination, section labels, button and
// link labels, aria labels, generated strings, and the theme-owned 404 page.
// Home and About copy lives in the corresponding src/content folders.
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
  'nav.blog': 'Poems',
  'nav.photos': 'Photos',
  'nav.pieces': 'Pieces',
  'nav.search': 'Search',
  'nav.label': 'Main navigation',
  'nav.brandHome': '{site} home',
  'theme.toRain': 'Moonlit sky · Switch to a moonless rainy night',
  'theme.toStars': 'Moonless night · Switch to a moonlit sky',
  'theme.auto': 'Following Shanghai weather',
  'sky.settings': 'Background settings',
  'sky.stars': 'Moon',
  'sky.rain': 'Rain',
  'sky.magnitude': 'Magnitude',
  'sky.unit': ' mag',
  'sky.lines': 'Constellation lines',
  'sky.labels': 'Show constellation names and boundaries',
  'sky.spikeLength': 'Spike length',
  'sky.starSize': 'Star size',
  'sky.twinkle': 'Twinkling',
  'sky.milkyWay': 'Milky Way',
  'sky.density': 'Rain density',
  'sky.speed': 'Fall speed',
  'sky.length': 'Streak length',
  'sky.shuffle': 'Random sky',
  'moon.settings': 'Moon settings',
  'moon.phase': 'Moon phase',
  'moon.toNorth': 'Southern hemisphere · Switch to northern hemisphere',
  'moon.toSouth': 'Northern hemisphere · Switch to southern hemisphere',
  'moon.waxing-crescent': 'Waxing crescent',
  'moon.first-quarter': 'First quarter',
  'moon.waxing-gibbous': 'Waxing gibbous',
  'moon.full': 'Full moon',
  'moon.waning-gibbous': 'Waning gibbous',
  'moon.last-quarter': 'Last quarter',
  'moon.waning-crescent': 'Waning crescent',
  'social.label': 'Social links',

  // Pagination
  'pagination.label': 'Pagination',

  // Poetry index
  'blog.title': 'Poems',
  'blog.empty': 'No poems yet.',
  'blog.tagsNavLabel': 'Poem tags',
  'blog.moreTags': 'More tags',

  // Tag archive — every string here is generated from the tag, so it stays
  // in the dictionary even though it reads like page copy.
  'tag.title': 'Poems tagged “{tag}”',
  'tag.description': 'Poems tagged {tag} on {site}.',
  'tag.allPosts': 'All poems',

  // Poem
  'post.readingTime': '{minutes} min read',
  'post.tocLabel': 'Table of contents',
  'post.contentsEyebrow': 'Contents',
  'post.adjacentLabel': 'Adjacent poems',
  'post.previous': 'Previous',
  'post.next': 'Next',
  'post.relatedEyebrow': 'Related',
  'post.breadcrumbHome': 'Home',
  'post.breadcrumbBlog': 'Poems',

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
  'works.calendar': 'Lunar almanac',
  'works.openMap': 'Open online lunar map',
  'works.openOnline': 'Open online version',
  'works.offlineHint':
    'Open once online and let caching finish to use it offline in the same browser.',
  'works.parents': 'From',
  'works.branch': 'Branch of',
  'works.peers': 'Related projects',

  'lunar.back': 'Back to Lunar albums',
  'lunar.page': 'Page {page}',
  'lunar.previousPage': 'Previous page',
  'lunar.nextPage': 'Next page',
  'lunar.select': 'View image {index}',
  'lunar.original': 'Read the original',
  'lunar.viewer': 'View full image',
  'lunar.previous': 'Previous image',
  'lunar.next': 'Next image',
  'lunar.close': 'Close image',
  'lunar.openPanorama': 'View panorama',
  'lunar.panorama': 'Lunar panorama',
  'lunar.pair': 'Images {left} + {right}',
  'lunar.zoomIn': 'Zoom in',
  'lunar.zoomOut': 'Zoom out',
  'lunar.actualSize': 'Actual size',
  'lunar.fit': 'Fit to window',
  'lunar.mouseHelp': 'Scroll to zoom · Drag to pan',
  'lunar.touchHelp': 'Pinch to zoom · Drag to pan',

  'photos.empty': 'No photos yet.',
  'photos.unfiled': 'Uncategorized',
  'pieces.title': 'Pieces',
  'pieces.empty': 'No pieces yet.',

  // About
  'about.title': 'About',
  'about.source': 'Site source',

  // Search
  'search.title': 'Search',
  'search.fallback': 'Search is temporarily unavailable.',
  'search.noscript': 'Search requires JavaScript.',

  // 404 — a theme-owned page, so its copy belongs here
  'notFound.title': 'Page not found',
  'notFound.description': 'The page you were looking for does not exist.',
  'notFound.home': 'Back home',
};

/** The shape every dictionary must implement. */
export type UIStrings = typeof en;

/** Every valid translation key. */
export type UIKey = keyof UIStrings;
