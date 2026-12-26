import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const read = (name) =>
  JSON.parse(readFileSync(new URL('../src/data/' + name + '.json', import.meta.url), 'utf8'));
const { targets, places } = read('lunar-places');
const rows = [...read('moon-2026').rows, ...read('moon-2027').rows];

test('every lunar effect and libration target links to known lunar positions', () => {
  const seen = new Set();
  for (const row of rows) {
    if (!['Clair-Obscur Events', '极端天平动'].includes(row.cat)) continue;
    const names = targets[row.title];
    assert.ok(names?.length, row.title);
    for (const name of names) {
      const place = places[name];
      assert.ok(place, name);
      assert.ok(Math.abs(place.lon) <= 180 && Math.abs(place.lat) <= 90, name);
      assert.ok(Number.isInteger(place.zoom) && place.zoom >= 0 && place.zoom <= 8);
      if (name !== 'Lambert Gamma') assert.match(place.iau, /^\d+$/);
      seen.add(name);
    }
  }
  assert.deepEqual(seen, new Set(Object.keys(places)));
});

test('compound events retain all their individual locations', () => {
  assert.deepEqual(targets['Lunar X/V/L'], ['La Caille', 'Blanchinus', 'Ukert M', 'Deluc R']);
  assert.deepEqual(targets['Eyes of Clavius'], ['Clavius', 'Clavius C', 'Clavius D']);
  assert.deepEqual(targets['Two stars at Mons Ampère & Mons Huygens'], [
    'Mons Ampère',
    'Mons Huygens',
  ]);
  assert.deepEqual([places['Lambert Gamma'].lon, places['Lambert Gamma'].lat], [-18.44, 26.46]);
});

test('all light events have near-side marker coordinates, including each X/V/L component', () => {
  const { markers } = read('lunar-places');
  for (const row of rows.filter((r) => r.cat === 'Clair-Obscur Events')) {
    const names = row.title.startsWith('Lunar X/V')
      ? row.title
          .slice(6)
          .split('/')
          .map((c) => 'Lunar ' + c)
      : [row.title];
    for (const name of names) {
      const point = markers[name];
      assert.ok(point && Math.abs(point.lon) <= 90 && Math.abs(point.lat) <= 90, name);
    }
  }
  assert.deepEqual(markers['Lunar X'], { lon: 1.04, lat: -25.21 });
  assert.deepEqual(markers['Lunar V'], { lon: 2.3, lat: 8 });
  assert.deepEqual(markers['Lunar L'], { lon: 1.7, lat: -53.48 });
});
