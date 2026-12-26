import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { clockTime, isSurfaceEvent, newYearMorning, planNight } from '../src/lib/lunar-night.ts';
import { nightGraphic } from '../src/lib/night-graphic.ts';
import { compareRecommendations, shotDetails } from '../src/lib/moon-shooting.ts';
import {
  archiveTitle,
  categories,
  clairObscur,
  forecastLabels,
  isDailyEvent,
  recommendationTitle,
} from '../src/lib/moon-labels.ts';

const read = (name) =>
  JSON.parse(readFileSync(new URL('../src/data/' + name + '.json', import.meta.url), 'utf8'));
const previous = read('moon-2026');
const { days, rows } = read('moon-2027');
const catalogue = read('nights/catalogue');
const surface = rows.filter(isSurfaceEvent);
const nights = Object.assign(
  {},
  ...[2026, 2027].flatMap((year) =>
    Array.from({ length: 12 }, (_, i) => read(`nights/${year}-${String(i + 1).padStart(2, '0')}`)),
  ),
);
const plan = (day, minimum = 15) => planNight(day, nights[day], catalogue, surface, minimum);
const times = (day, shot) =>
  [shot.first, shot.best, shot.last].map((i) => clockTime(nights[day].first + catalogue.step * i));

test('the archive separates both families from ordinary calendar events without dropping rows', () => {
  assert.equal(clairObscur, 'Clair-Obscur Events');
  assert.equal(archiveTitle, '天平动与 Clair-Obscur Events 年表');
  assert.equal(surface.filter((r) => r.cat === '极端天平动').length, 88);
  assert.equal(surface.filter((r) => r.cat === 'Clair-Obscur Events').length, 873);
  assert.equal(rows.filter((r) => !isSurfaceEvent(r)).length, 462);
  for (const r of surface) {
    if (r.cat === '极端天平动') assert.ok(catalogue.limb.some((f) => f.name === r.key));
    else assert.ok(catalogue.anchors[r.title]?.length, r.title);
  }
});

test('daily events include Clair-Obscur Events and exclude both kinds of terrain targets', () => {
  assert.equal(recommendationTitle, '摄影/目视目标推荐');
  for (const list of [previous.rows, rows]) {
    const daily = list.filter(isDailyEvent);
    assert.deepEqual(
      daily.filter(isSurfaceEvent),
      list.filter((r) => r.cat === clairObscur),
    );
    assert.equal(daily.length, list.filter((r) => r.cat !== '极端天平动').length);
  }
  assert.equal(isDailyEvent({ cat: '阴影带' }), false);
  const day = '2027-01-18';
  const entries = rows.filter(
    (r) => isDailyEvent(r) && r.s.slice(0, 10) <= day && r.e.slice(0, 10) >= day,
  );
  assert.equal(entries.length, 7);
  assert.equal(entries.filter(isSurfaceEvent).length, 5);
});

test('the 2026 calendar has its own dates, eclipses and planetary occultations', () => {
  assert.equal(Object.keys(previous.days).length, 365);
  assert.equal(previous.days['2026-02-17'].lunar, '正月初一');
  assert.deepEqual(
    previous.rows.filter((r) => r.cat === '月食').map((r) => [r.t.slice(0, 10), r.title]),
    [
      ['2026-03-03', '月全食'],
      ['2026-08-28', '月偏食'],
    ],
  );
  assert.equal(previous.rows.filter((r) => r.cat === '月掩行星').length, 4);
  for (const row of previous.rows) {
    assert.ok(row.s <= row.t && row.t <= row.e && row.e >= '2026-01-01' && row.s < '2027-01-01');
    if (row.cat === clairObscur) assert.ok(catalogue.anchors[row.title]?.length, row.title);
  }
});

test('December 31 includes events starting on January 1 without adding them to the old year', () => {
  const day = '2026-12-31';
  const extra = newYearMorning('2026', rows);
  const events = previous.rows.filter(isSurfaceEvent).concat(extra);
  const shot = planNight(day, nights[day], catalogue, events, 15).find(
    (s) => s.event?.title === "Gruithuisen's Lunar City",
  );
  assert.deepEqual(times(day, shot), ['次日 02:25', '次日 04:15', '次日 06:15']);
  assert.ok(extra.includes(shot.event));
  assert.ok(!previous.rows.some((r) => r.title === shot.event.title && r.s === shot.event.s));
});

test('calendar captions use the full terms without changing dates, locations or values', () => {
  for (const row of [...previous.rows, ...rows]) {
    const { title, info, ...rest } = forecastLabels(row);
    assert.deepEqual({ ...rest, title: row.title, info: row.info }, row);
    if (isSurfaceEvent(row)) assert.equal(title, row.title);
    else assert.ok(categories[row.cat], row.cat);
    assert.doesNotMatch(info, /月缘余量|单采样点|[地站]心高度 /);
    if (row.cat === '月面大小') assert.match(info, /地月距离 [\d,]+ km/);
    if (row.cat === '极端天平动') assert.match(info, /到月缘的角距离 [\d.]+°/);
    assert.deepEqual(info.match(/[\d.]+/g), row.info.match(/[\d.]+/g));
  }
});

test('the three kinds of targets distinguish angles at the observing site and on the Moon', () => {
  const day = '2027-01-18';
  const shots = plan(day);
  const example = shots.find((s) => s.feature?.name === 'Rima Diophantus');
  const text = (shot) => shotDetails(shot, nights[day]).replace(/<[^>]+>/g, '');
  assert.match(text(example), /地月距离 360,969 km/);
  assert.match(text(example), /月球方位角 153\.9°/);
  assert.match(text(example), /观测站的太阳高度角 -32\.2°/);
  assert.match(text(example), /地貌中心的太阳高度角 5\.1°/);
  for (const kind of ['relief', 'limb', 'light']) {
    const details = text(shots.find((s) => s.kind === kind));
    assert.match(details, /地月距离 [\d,]+ km/);
    assert.match(details, /天平动经度 [\d.]+°[WE]/);
    assert.match(details, /天平动纬度 [\d.]+°[NS]/);
    assert.match(details, kind === 'light' ? /参考点的太阳高度角/ : /地貌中心的太阳高度角/);
    assert.doesNotMatch(details, /月距(?!离)|本站月球方位|光影指示点|月高/);
  }
});

test('each evening has one continuous dark track through the following morning, including New Year', () => {
  assert.deepEqual(Object.keys(nights), [...Object.keys(previous.days), ...Object.keys(days)]);
  for (const [day, n] of Object.entries(nights)) {
    assert.ok(n.first >= 16 * 60 && n.first < 24 * 60, day);
    assert.ok(n.first + (n.sky.length - 1) * catalogue.step > 28 * 60, day);
    for (const s of n.sky) {
      assert.equal(s.length, 9);
      assert.ok(s.every(Number.isFinite));
      assert.ok(s[2] <= -6 && s[3] > 340000 && s[3] < 420000 && s[4] >= 0 && s[4] <= 100, day);
    }
  }
  assert.equal(clockTime(1440), '次日 00:00');
});

test('diameter determines the Tsukikage low-Sun band', () => {
  for (const f of catalogue.relief) {
    assert.ok(f.km >= 15 && f.km <= 300);
    assert.deepEqual([f.low, f.high], f.km < 20 ? [5, 18] : f.km < 80 ? [3, 12] : [2, 8], f.name);
  }
});

test('each landmark matches one exact catalogue name and belongs to only one tier', () => {
  const names = read('lunar-landmarks').flat();
  assert.equal(new Set(names).size, names.length);
  for (const name of names)
    assert.equal(catalogue.relief.filter((f) => f.name === name).length, 1, name);
});

test('the default order favours recognisable relief while respecting tonight’s conditions', () => {
  const ranked = (day, minimum) =>
    plan(day, minimum)
      .filter((s) => s.kind === 'relief')
      .sort(compareRecommendations);
  const names = (shots) => shots.map((s) => s.feature.name);
  assert.equal(ranked('2027-01-01')[0].feature.name, 'Copernicus');
  const day = '2027-01-18';
  const shots = ranked(day);
  assert.deepEqual(names(shots.slice(0, 5)), [
    'Gassendi',
    'Kepler',
    'Schiller',
    'Newton',
    'Rima Diophantus',
  ]);
  assert.deepEqual(times(day, shots[0]), ['23:45', '次日 00:05', '次日 02:00']);
  assert.ok(!names(ranked(day, 45)).includes('Gassendi'));
  // Within a tier the better observing conditions win, even for a newly prioritised feature.
  assert.deepEqual(names(ranked('2027-01-10').slice(0, 2)), ['Langrenus', 'Petavius']);
  assert.deepEqual(names(ranked('2027-01-24').slice(0, 2)), ['Petavius', 'Langrenus']);
});

test('other lists still use the libration margin and the time of Clair-Obscur Events', () => {
  const shots = plan('2027-01-18');
  for (const kind of ['limb', 'light']) {
    const group = shots.filter((s) => s.kind === kind).reverse();
    const expected = [...group].sort((a, b) =>
      kind === 'limb' ? b.margin - a.margin : a.best - b.best,
    );
    assert.deepEqual(group.sort(compareRecommendations), expected);
  }
});

test('photography tracks clip Tsukikage landform windows to local darkness and Moon altitude', () => {
  // Gassendi crosses 2 degrees at 23:42:07 CST. Moon height at 00:05 is 38.78562°.
  const day = '2027-01-18';
  const gassendi = plan(day).find((s) => s.feature?.name === 'Gassendi');
  assert.deepEqual(times(day, gassendi), ['23:45', '次日 00:05', '次日 02:00']);
  assert.ok(gassendi.rising);
  assert.ok(Math.abs(nights[day].sky[gassendi.best][0] - 38.78562) < 0.001);
  assert.equal(
    plan(day, 45).some((s) => s.feature?.name === 'Gassendi'),
    false,
  );
  const copernicus = plan('2027-01-01').find((s) => s.feature?.name === 'Copernicus');
  assert.deepEqual(times('2027-01-01', copernicus), ['次日 03:25', '次日 05:00', '次日 05:40']);
  assert.equal(copernicus.rising, false);
  assert.deepEqual(plan('2027-01-07'), []);
});

test('an overnight light effect is attributed to the evening and clipped even when its nominal peak is too late', () => {
  const day = '2027-01-18';
  const light = plan(day).find((s) => s.event?.title === "Gruithuisen's Mob");
  assert.deepEqual(times(day, light), ['次日 00:10', '次日 02:00', '次日 02:00']);
  assert.equal(light.event.t, '2027-01-19 04:03:39');
  assert.ok(!plan('2027-01-19').some((s) => s.event === light.event));
  const compound = plan('2027-10-07').find((s) => s.event?.title === 'Lunar X/V/L');
  assert.deepEqual(times('2027-10-07', compound), ['21:25', '21:30', '21:30']);
});

test('libration is assessed every night, with the largest topocentric margin as its optimum', () => {
  const day = '2027-01-18';
  const shot = plan(day).find((s) => s.kind === 'limb' && s.feature.name === 'Boussingault');
  assert.deepEqual(times(day, shot), ['17:55', '19:30', '次日 02:00']);
  assert.ok(Math.abs(shot.margin - 18.2816) < 0.001);
  assert.ok(Math.abs(90 - shot.solar - 69.6506) < 0.001);
  assert.ok(!plan('2027-01-22').some((s) => s.kind === 'limb'));
});

const locatorLinks = (day, shot) => {
  const markup = nightGraphic(nights[day], catalogue, 15, '', shot);
  return Array.from(
    markup.matchAll(/<a class="locator-(?:link|pin)" href="([^"]+)"/g),
    (m) => new URL(m[1]),
  );
};

test('the locator stays clickable without an arrow and the graph labels the altitude angle', () => {
  const day = '2027-01-18';
  const gassendi = plan(day).find((s) => s.feature?.name === 'Gassendi');
  const chart = nightGraphic(nights[day], catalogue, 15, '伽桑狄', gassendi);
  assert.match(chart, /aria-label="在 LunarMap 中查看 Gassendi"/);
  assert.match(chart, /最低高度角 15 度/);
  assert.match(chart, /高度角 38\.8°/);
  assert.match(chart, /视直径 [\d.]+′/);
  assert.doesNotMatch(chart, /↗|月高/);
});

test('tab labels reserve space for long names and empty lists without duplicating the active map or curve', () => {
  const day = '2027-01-17';
  const shots = plan(day);
  const target = shots.find((s) => s.feature?.name === 'Clavius');
  const effect = shots.find((s) => s.event?.title === "Lenham's interrupted western shadow");
  const chart = nightGraphic(nights[day], catalogue, 15, '克拉维斯', target, [
    { name: effect.event.title, shot: effect },
    { name: '' },
  ]);
  assert.match(chart, /aria-label="在 LunarMap 中查看 Clavius"/);
  for (const cls of ['locator-link', 'lunar-locator', 'curve', 'best-dot']) {
    assert.equal(chart.split(`class="${cls}"`).length - 1, 1, cls);
  }
  const labels = Array.from(
    chart.matchAll(/class="selected-shot" aria-hidden="true">\s*<span>([^<]+)<\/span>/g),
    (m) => m[1],
  );
  assert.deepEqual(labels, [effect.event.title, '夜间月相']);
});

test('the lunar disc links to the selected landform, follows the far limb and works on empty nights', () => {
  const day = '2027-01-18';
  const gassendi = plan(day).find((s) => s.feature?.name === 'Gassendi');
  assert.match(locatorLinks(day, gassendi)[0].hash, /,ortho,16,near,feature,2111$/);
  const limb = plan('2027-01-19').find((s) => s.feature?.name === 'Mare Australe');
  const [url] = locatorLinks('2027-01-19', limb);
  assert.match(url.hash, /^#91\.9,-47\.75,3,1,orthoFar,4,far,feature,3665$/);
  assert.equal(locatorLinks('2027-01-07')[0].hash, '');
});

test('the three markers of a compound event have separate LunarMap destinations', () => {
  const day = '2027-10-07';
  const shot = plan(day).find((s) => s.event?.title === 'Lunar X/V/L');
  const links = locatorLinks(day, shot);
  assert.deepEqual(
    links.map((url) => decodeURIComponent(url.hash.split(',').at(-1))),
    ['Lunar X', 'Lunar V', 'Lunar L'],
  );
});

test('all recommended samples fall within their local and event windows', () => {
  const counts = { relief: 0, limb: 0, light: 0 };
  for (const [day, night] of Object.entries(nights)) {
    const midnight = Date.parse(day + 'T00:00:00+08:00');
    const stamp = (i) => midnight + (night.first + i * catalogue.step) * 60000;
    for (const shot of plan(day)) {
      counts[shot.kind]++;
      assert.ok(shot.first <= shot.best && shot.best <= shot.last);
      for (let i = shot.first; i <= shot.last; i++) {
        assert.ok(night.sky[i][0] >= 15);
        if (shot.kind === 'limb') assert.ok(night.sky[i][4] <= 98);
      }
      if (shot.kind === 'relief')
        assert.ok(shot.solar >= shot.feature.low && shot.solar <= shot.feature.high);
      if (shot.kind === 'limb')
        assert.ok(shot.solar >= 1 && shot.solar <= 30 && shot.margin > shot.feature.radius);
      if (shot.kind === 'light') {
        const parse = (s) => Date.parse(s.replace(' ', 'T') + '+08:00');
        assert.ok(stamp(shot.first) >= parse(shot.event.s));
        assert.ok(stamp(shot.last) <= parse(shot.event.e));
        const best = Math.min(stamp(shot.last), Math.max(stamp(shot.first), parse(shot.event.t)));
        assert.ok(Math.abs(stamp(shot.best) - best) <= 150000);
      }
    }
  }
  assert.ok(Object.values(counts).every((n) => n > 0));
});
