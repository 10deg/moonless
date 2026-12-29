import assert from 'node:assert/strict';
import test from 'node:test';
import { lunarAlbumPages, lunarAlbums, lunarPosts, photoAlbums } from '../src/lib/albums.ts';

const photo = (id, album, day, draft = false) => ({
  id,
  data: { album, publishDate: new Date(2026, 0, day), draft },
});

test('albums and photos follow the latest published entries and exclude drafts', () => {
  const older = photo('older', '月面', 1);
  const city = photo('city', '夜色', 2);
  const latest = photo('latest', '月面', 3);
  const hidden = photo('hidden', '夜色', 4, true);
  const draft = photo('draft', '草稿', 5, true);
  const albums = photoAlbums([older, city, hidden, latest, draft], '未分类');
  assert.deepEqual(albums, [
    { title: '月面', slug: '月面', entries: [latest, older] },
    { title: '夜色', slug: '夜色', entries: [city] },
  ]);
  assert.deepEqual(photoAlbums([draft], '未分类'), []);
  assert.deepEqual(photoAlbums([], '未分类'), []);
});

test('untagged photos share a fallback album and special characters stay in one URL segment', () => {
  const photos = [undefined, '', '上海 / 夜景 #1', '上海~20~夜景', '..'].map((name, i) =>
    photo(String(i), name, i + 1),
  );
  const albums = photoAlbums(photos, '未分类');
  assert.equal(albums.length, 4);
  assert.equal(albums.find(({ title }) => title === '未分类').entries.length, 2);
  assert.equal(new Set(albums.map(({ slug }) => slug)).size, albums.length);
  for (const { slug } of albums) assert.doesNotMatch(slug, /[.\s/?#]/);
});

test('lunar albums use folder paths, keep numbered posts in order and skip drafts', () => {
  const moon = photo('lunar-100/001-moon', 'Lunar 100', 3);
  const next = photo('lunar-100/2-earthshine', 'Lunar 100', 2);
  const later = photo('lunar-100/10-mare', 'Lunar 100', 1);
  const another = photo('other/first', '另一册', 4);
  const hidden = photo('lunar-100/000-intro', 'Lunar 100', 5, true);
  const draft = photo('draft/first', '草稿', 6, true);
  assert.deepEqual(lunarAlbums([another, later, next, moon, hidden, draft]), [
    { slug: 'lunar-100', title: 'Lunar 100', entries: [moon, next, later] },
    { slug: 'other', title: '另一册', entries: [another] },
  ]);
  assert.deepEqual(lunarAlbums([draft]), []);
});

test('lunar pages keep numerical order, count published articles per album and preserve the first URL', () => {
  const series = Array.from({ length: 25 }, (_, i) => photo(`lunar-100/${i + 1}`, 'Lunar 100', 1));
  const pages = lunarAlbumPages([
    ...series.toReversed(),
    photo('lunar-100/12a', 'Lunar 100', 1, true),
    photo('other/first', '另一册', 1),
  ]);
  const paths = ['lunar-100', 'lunar-100/page/2', 'lunar-100/page/3'];
  assert.deepEqual(
    pages.map(({ path }) => path),
    [...paths, 'other'],
  );
  assert.deepEqual(
    pages.map(({ entries }) => entries.length),
    [12, 12, 1, 1],
  );
  assert.deepEqual(
    pages.slice(0, 3).flatMap(({ entries }) => entries),
    series,
  );
  for (const [index, page] of pages.slice(0, 3).entries()) {
    assert.equal(page.index, index);
    assert.equal(page.total, series.length);
    assert.deepEqual(page.paths, paths);
  }
  assert.deepEqual(pages[3].paths, ['other']);
  assert.equal(pages[3].total, 1);
  assert.equal(lunarAlbumPages(series.slice(0, 24)).length, 2);
  assert.deepEqual(lunarAlbumPages([]), []);
});

test('article navigation crosses page boundaries within an album and follows references across albums', () => {
  const articles = Array.from({ length: 13 }, (_, i) => ({
    id: `lunar-100/${i + 1}`,
    data: { album: 'Lunar 100', title: `Article ${i + 1}`, cardTitle: `No.${i + 1}` },
  }));
  const note = {
    id: 'observing-notes/valley',
    data: { album: '观月笔记', title: '观月笔记 | 蛇谷' },
    rendered: {
      html: '<a href="../../lunar-100/12/">one</a><a href="../../lunar-100/12/#photo-2">two</a>',
    },
  };
  articles[12].rendered = {
    html: '<a href="../12/">previous</a><a href="../4/">earlier</a><a href="#photo-1">image</a>',
  };
  const draft = { ...note, id: 'observing-notes/other', data: { ...note.data, draft: true } };
  const pages = lunarPosts([draft, note, ...articles.toReversed()]).map(({ props }) => props);
  assert.equal(pages.length, 14);
  assert.equal(pages[11].next.title, 'No.13');
  assert.equal(pages[12].previous.title, 'No.12');
  assert.equal(pages[12].albumPath, 'lunar-100/page/2');
  assert.equal(pages[12].next, undefined);
  assert.equal(pages[13].previous, undefined);
  assert.deepEqual(pages[11].related, [{ id: note.id, title: note.data.title }]);
  assert.deepEqual(pages[3].related, [{ id: 'lunar-100/13', title: 'No.13' }]);
});
