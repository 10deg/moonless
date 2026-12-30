import assert from 'node:assert/strict';
import test from 'node:test';
import {
  actionConnector,
  arrange,
  branchLayout,
  calendarMapConnector,
  connector,
  workNodes,
} from '../src/lib/workflow.ts';

const project = (id, ...parents) => ({ id, parents });

test('web apps stay with their projects while the calendar keeps its own row', () => {
  const entry = (id, order, data) => ({
    id,
    data: { order, parents: [], peers: [], additionalLinks: [], ...data },
  });
  const planet = entry('planetphase', 1, {
    link: 'https://10deg.github.io/PlanetPhase/',
    linkLabel: 'GitHub Pages',
    linkStyle: 'offline',
  });
  const map = entry('lunarmap-lite', 2, {
    link: 'https://10deg.github.io/LunarMap_sta/',
    linkLabel: 'GitHub Pages',
    linkStyle: 'map',
  });
  const light = entry('lunarlight', 3, {
    link: '/works/moon-2027/',
    linkLabel: '2027',
    linkStyle: 'calendar',
    additionalLinks: [{ href: '/works/moon-2026/', label: '2026' }],
  });
  const nodes = workNodes([light, map, planet]);
  assert.deepEqual(
    arrange(nodes).map((row) => row.map(({ id }) => id)),
    [['planetphase', 'lunarmap-lite', 'lunarlight'], ['lunarlight:page']],
  );
  assert.deepEqual(
    nodes.map(({ links }) => links.map(({ href }) => href)),
    [[planet.data.link], [map.data.link], [], ['/works/moon-2027/', '/works/moon-2026/']],
  );
});

test('web arrows point from each project to its button above, below or on the right', () => {
  const card = { x: 210, right: 232, top: 80, bottom: 155, coverY: 102 };
  const above = { top: 10, bottom: 56, left: 146 };
  const below = { top: 179, bottom: 225, left: 146 };
  const beside = { top: 94, bottom: 140, left: 270 };
  assert.equal(actionConnector(card, above), 'M210,76 V60');
  assert.equal(actionConnector(card, below), 'M210,159 V175');
  assert.equal(actionConnector(card, beside), 'M237,102 H265');
});

test('the calendar links to the left of the map or below its horizontal project arrow', () => {
  const calendar = { x: 80, bottom: 200 };
  const below = { left: 175, right: 285, top: 250, bottom: 296 };
  const beside = { left: 290, right: 390, top: 155, bottom: 201 };
  assert.equal(calendarMapConnector(calendar, below, 220), 'M80,205 V266 q0,7 7,7 H170');
  assert.equal(
    calendarMapConnector(calendar, beside, 215),
    'M80,205 V224 q0,7 7,7 H333 q7,0 7,-7 V206',
  );
});

test('peer links across the fork leave projects and their branches on their original levels', () => {
  const center = { ...project('tsukikage'), peers: ['moonpalette', 'planetphase'] };
  const planet = { ...project('planetphase'), peers: ['lunarmap-tsukikage'] };
  const root = [project('moonpalette'), center, planet];
  const light = project('tsukikage-light', 'tsukikage');
  const map = project('lunarmap-tsukikage', 'tsukikage');
  const calendar = project('tsukikage-light:page', light.id);
  const lunarMap = project('lunarmap', map.id);
  const lite = project('lunarmap-lite', lunarMap.id);
  const page = project('lunarmap-lite:page', lite.id);
  const rows = arrange([...root, light, calendar, map, lunarMap, lite, page]);
  assert.deepEqual(rows, [root, [light, map], [calendar, lunarMap], [lite], [page]]);
  const layout = branchLayout(rows);
  assert.equal(layout.has(center.id), false);
  assert.deepEqual(layout.get(calendar.id), { side: 'left', span: 3 });
  for (const node of [map, lunarMap, lite, page]) {
    assert.deepEqual(layout.get(node.id), { side: 'right', span: 1 });
  }
  assert.throws(() => arrange([center]), /Unknown peer "moonpalette"/);
  assert.throws(() => arrange([...root, { ...map, peers: ['tsukikage'] }]), /non-parent/);
  assert.throws(() => arrange([...root, map, { ...lunarMap, peers: [planet.id] }]), /adjacent/);
});

test('vertical peer links use a separate port from each branch of the fork', () => {
  const top = { x: 160, bottom: 90, row: 1 };
  const planet = { ...top, x: 250 };
  const map = { x: 250, left: 225, right: 275, top: 140, coverY: 165, row: 2 };
  const light = { ...map, x: 70, left: 45, right: 95 };
  assert.equal(connector(planet, map, 320, 'peer'), 'M250,95 V135');
  assert.equal(connector(map, planet, 320, 'peer'), 'M250,95 V135');
  assert.equal(connector(top, map, 320, 'branch'), 'M160,95 V157 q0,8 8,8 H218');
  assert.equal(connector(top, light, 320, 'branch'), 'M160,95 V157 q0,8 -8,8 H102');
});

test('the staggered peer link turns before the PlanetPhase button on narrow screens', () => {
  const planet = { x: 260, bottom: 90, row: 1, actionTop: 120 };
  const map = { x: 200, top: 190, row: 2 };
  assert.equal(
    connector(planet, map, 320, 'peer'),
    'M260,95 V101 a7,7 0 0 1 -7,7 H207 a7,7 0 0 0 -7,7 V185',
  );
});

test('narrow screens keep the drops to wider link groups vertical', () => {
  const light = { x: 62, bottom: 152, row: 2, side: 'left' };
  const calendar = { x: 75, top: 196, row: 3, side: 'left' };
  assert.equal(connector(light, calendar, 320), 'M62,157 V191');
});

test('published links stop spanning when the other branch merges or forks', () => {
  const root = project('root');
  const a = project('a', 'root');
  const b = project('b', 'root');
  const child = project('child', 'a');
  const merged = project('merged', 'child', 'b');
  const mergedLayout = branchLayout(arrange([root, a, b, child, merged]));
  assert.deepEqual(mergedLayout.get('b'), { side: 'right', span: 2 });
  assert.equal(mergedLayout.has('merged'), false);
  const fork = branchLayout(
    arrange([root, a, b, child, project('x', 'child'), project('y', 'child')]),
  );
  assert.equal(fork.get('b').span, 2);
  assert.deepEqual(fork.get('y'), { side: 'right', span: 1 });
});

test('the short arrow between compact rows connects their icons, not their text', () => {
  const start = { x: 200, left: 100, right: 140, top: 0, bottom: 44, row: 1, compact: true };
  const end = { ...start, top: 64, bottom: 108, row: 2 };
  assert.equal(connector(start, end, 320), 'M120,47 L120,61');
  assert.equal(connector(end, start, 320), connector(start, end, 320));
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
