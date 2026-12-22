import assert from 'node:assert/strict';
import test from 'node:test';
import { photoAlbums } from '../src/lib/albums.ts';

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
