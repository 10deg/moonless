import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { annualHighlights } from '../src/lib/moon-highlights.ts';

const read = (year) =>
  JSON.parse(readFileSync(new URL(`../src/data/moon-${year}.json`, import.meta.url), 'utf8')).rows;
const previous = annualHighlights(read(2026));
const current = annualHighlights(read(2027));

test('each origin compares its own largest and smallest full moon, even for a shared date', () => {
  const [earth, station] = current.diameters;
  assert.deepEqual([earth.ref, station.ref], ['地心', '站心']);
  for (const { pair } of current.diameters) {
    assert.deepEqual(
      pair.map((m) => m.label),
      ['最大满月', '最小满月'],
    );
    assert.equal(pair[0].time, '2027-01-22 20:17:57');
  }
  assert.deepEqual(
    current.diameters.map(({ pair, difference }) => [
      pair[0].diameter,
      pair[0].distance,
      pair[1].time,
      difference.toFixed(1),
    ]),
    [
      [33.4, 357644.9, '2027-07-18 23:45:39', '13.5'],
      [33.757, 353862.2, '2027-08-17 15:29:24', '15.6'],
    ],
  );
  const [geo, site] = previous.diameters;
  assert.notEqual(geo.pair[0].time, site.pair[0].time);
  assert.equal(geo.pair[1].time, '2026-05-31 16:45:55');
  assert.equal(site.pair[1].time, geo.pair[1].time);
});

test('the full moon comparison excludes annual extrema across all phases', () => {
  const fullMoons = read(2027).filter((row) => ['最大满月', '最小满月'].includes(row.title));
  assert.deepEqual(annualHighlights(fullMoons).diameters, current.diameters);
  assert.deepEqual(
    current.diameters.map(({ pair }) => pair.map((moon) => moon.diameter)),
    [
      [33.4, 29.424],
      [33.757, 29.197],
    ],
  );
});

test('one supermoon lists only the origins that met the distance threshold', () => {
  assert.equal(previous.supermoons.size, 3);
  assert.deepEqual(
    Array.from(current.supermoons, ([t, matches]) => [t, matches.map((r) => r.ref)]),
    [
      ['2027-01-22 20:17:57', ['地心', '站心']],
      ['2027-12-14 00:09:24', ['站心']],
    ],
  );
});

test('each phase contributes its highest station forecast and all occultations are kept', () => {
  for (const { highest } of [previous, current]) {
    assert.equal(highest.length, 4);
    assert.equal(new Set(highest.map((r) => r.title)).size, 4);
    assert.ok(highest.every((r) => r.ref === '站心' && /^最高.+月 · 第1名$/.test(r.title)));
    assert.ok(highest.every((r, i) => !i || r.alt <= highest[i - 1].alt));
  }
  assert.equal(current.occultations.length, 0);
  assert.deepEqual(
    previous.occultations.map((r) => r.title),
    ['月掩水星', '月掩金星', '月掩金星', '月掩木星'],
  );
});

test('the five crescent picks balance illumination with altitude and twilight', () => {
  for (const { crescents } of [previous, current]) {
    assert.equal(crescents.length, 5);
    assert.equal(new Set(crescents.map((r) => r.t)).size, 5);
    assert.ok(crescents.every((r) => r.ref === '站心' && r.cat === '极低照明率'));
  }
  assert.deepEqual(
    current.crescents.map((r) => r.t.slice(5, 10)),
    ['03-09', '05-07', '02-07', '06-05', '08-31'],
  );
  assert.equal(previous.crescents[0].t, '2026-08-12 05:02:20');
  const sample = current.crescents[0];
  const variants = [{ ...sample, alt: 3 }, { ...sample, sun: -1 }, { ...sample, si: 2 }, sample];
  const { crescents } = annualHighlights([
    ...read(2027).filter((r) => r.cat === '月面大小'),
    ...variants,
  ]);
  assert.equal(crescents[0], sample);
});
