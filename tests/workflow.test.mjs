import assert from 'node:assert/strict';
import test from 'node:test';
import { arrange, connector } from '../src/lib/workflow.ts';

const project = (id, ...parents) => ({ id, parents });

test('peer links keep projects on one level without moving branches', () => {
  const center = { ...project('tsukikage'), peers: ['planetphase', 'moonpalette'] };
  const root = [project('planetphase'), center, project('moonpalette')];
  const light = project('tsukikage-light', 'tsukikage');
  const map = project('lunarmap-tsukikage', 'tsukikage');
  const calendar = project('tsukikage-light:page', light.id);
  const lunarMap = project('lunarmap', map.id);
  const lite = project('lunarmap-lite', lunarMap.id);
  const page = project('lunarmap-lite:page', lite.id);
  assert.deepEqual(arrange([...root, light, calendar, map, lunarMap, lite, page]), [
    root,
    [light, map],
    [calendar, lunarMap],
    [lite],
    [page],
  ]);
  assert.throws(() => arrange([center]), /Unknown peer "planetphase"/);
  assert.throws(() => arrange([...root, { ...map, peers: ['tsukikage'] }]), /same level/);
});

test('peer connectors meet the sides of the covers in either direction', () => {
  const a = { x: 50, left: 0, right: 100, coverY: 37, top: 10, row: 1, index: 0 };
  const b = { ...a, x: 190, left: 140, right: 240, index: 1 };
  assert.equal(connector(a, b, 320), 'M107,37 L133,37');
  assert.equal(connector(b, a, 320), connector(a, b, 320));
  assert.match(connector(a, { ...b, index: 2 }, 320), /^M50,4 C.* 190,4$/);
});

test('branches of independent projects converge once, below all their parents', () => {
  const nodes = [
    project('merge', 'a1', 'b1'),
    project('a', 'base'),
    project('b'),
    project('b1', 'b'),
    project('a1', 'a'),
    project('base'),
    project('a2', 'a'),
  ];
  assert.deepEqual(
    arrange(nodes).map((row) => row.map((n) => n.id)),
    [['b', 'base'], ['a', 'b1'], ['a1', 'a2'], ['merge']],
  );
});

test('invalid connections report the offending work and missing or circular references', () => {
  assert.throws(() => arrange([project('child', 'gone')]), /"gone".*"child"/);
  assert.throws(() => arrange([project('a', 'b'), project('b', 'a')]), /a → b → a/);
  assert.throws(() => arrange([project('a', 'a')]), /a → a/);
});

test('connectors follow the measured card edges and use the margin across intervening rows', () => {
  const start = { x: 50, top: 0, bottom: 100, row: 1 };
  const end = { x: 180, top: 205, bottom: 310, row: 2 };
  assert.equal(connector(start, { ...end, x: 50 }, 320), 'M50,105 V200');
  assert.equal(
    connector(start, end, 320),
    'M50,105 V145.5 a7,7 0 0 0 7,7 H173 a7,7 0 0 1 7,7 V200',
  );
  assert.equal(
    connector({ ...start, x: 250 }, end, 320),
    'M250,105 V145.5 a7,7 0 0 1 -7,7 H187 a7,7 0 0 0 -7,7 V200',
  );
  const far = { ...end, top: 399, row: 3 };
  assert.match(connector(start, far, 320), /H10 a7,7 0 0 0 -7,7 V375 .* V394$/);
  assert.match(connector({ ...start, x: 250 }, far, 320), /H310 a7,7 0 0 1 7,7 V375/);
});
