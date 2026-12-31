import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import {
  frameStars,
  hoverFade,
  labelPosition,
  projectStars,
  randomDirection,
} from '../src/lib/stars.ts';
import {
  boundaryArcs,
  boundaryView,
  constellationAt,
  projectOutline,
  readBoundaries,
} from '../src/lib/constellations.ts';
import names from '../src/data/constellation-names.json' with { type: 'json' };
import { defaults, parseSettings, starScale } from '../src/lib/sky-settings.ts';

const bytes = readFileSync(new URL('../src/data/hipparcos.bin', import.meta.url));
const catalog = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
const pairs = readFileSync(new URL('../src/data/constellations.bin', import.meta.url));
const connections = new DataView(pairs.buffer, pairs.byteOffset, pairs.byteLength);
const rad = Math.PI / 180;
const boundaries = readBoundaries(
  readFileSync(new URL('../src/data/constellation-boundaries.dat', import.meta.url), 'ascii'),
  names,
);

test('Hipparcos reaches V=6.5 and retains the original V=6 selection', () => {
  assert.equal(catalog.byteLength, 8874 * 7);
  const magnitudes = [];
  for (let i = 0; i < catalog.byteLength; i += 7) {
    magnitudes.push(catalog.getInt16(i + 4, true) / 100);
    assert.ok(catalog.getUint8(i + 6) <= 2);
  }
  assert.equal(Math.min(...magnitudes), -1.44);
  assert.equal(Math.max(...magnitudes), 6.5);
  assert.equal(magnitudes.filter((m) => m === 6.5).length, 85);
  assert.equal(magnitudes.filter((m) => m <= 6).length, 5044);
});

test('random centers are uniform in right ascension and the sine of declination', (t) => {
  t.mock.method(Math, 'random', () => 0.25);
  const { ra, dec } = randomDirection();
  assert.equal(ra, Math.PI / 2);
  assert.ok(Math.abs(dec + Math.PI / 6) < 1e-12);
});

test('narrow fields resolve a disjoint faint catalogue only at increased exposure', () => {
  const file = readFileSync(new URL('../src/data/hipparcos-faint.bin', import.meta.url));
  const faint = new DataView(file.buffer, file.byteOffset, file.byteLength);
  assert.equal(faint.byteLength, 99013 * 7);
  for (let i = 0; i < faint.byteLength; i += 7) {
    const v = faint.getInt16(i + 4, true);
    assert.ok(v > 650 && v <= 1000);
  }
  const points = projectStars(faint, { ra: 85 * rad, dec: -3 * rad }, 1);
  const lens = { focal: 11000 };
  assert.equal(frameStars(points, 843, 881, 6.5).visible.length, 0);
  const zoomed = frameStars(points, 843, 881, 6.5, undefined, 1, 1, lens);
  assert.ok(zoomed.visible.length > 5);
  assert.equal(frameStars(points, 843, 881, 3, undefined, 1, 1, lens).visible.length, 0);
});

test('the poetry page retains the sky centre, stars and line endpoints', () => {
  const points = projectStars(catalog, { ra: 84 * rad, dec: -1.2 * rad });
  const frame = (camera) => frameStars(points, 1440, 900, 6.5, connections, 1, 1, camera);
  const wide = frame();
  const narrow = frame({ focal: 11000 });
  assert.ok(wide.focal < narrow.focal);
  assert.ok(narrow.visible.length > 0 && narrow.segments.length > 0);
  for (const point of narrow.visible) {
    const original = wide.visible.find((s) => s.index === point.index);
    assert.equal(point.phase, original.phase);
    assert.ok(Math.abs((point.x - 720) / narrow.focal - (original.x - 720) / wide.focal) < 1e-10);
    assert.ok(Math.abs((point.y - 450) / narrow.focal - (original.y - 450) / wide.focal) < 1e-10);
  }
  assert.ok(
    narrow.segments.some(({ a, b }) =>
      narrow.visible.some((s) => (s.x === a.x && s.y === a.y) || (s.x === b.x && s.y === b.y)),
    ),
  );
  assert.deepEqual(frame(), wide);
});

test('Orion has east on the left, north up and stars with distinct magnitudes and tints', () => {
  const sky = projectStars(catalog, { ra: 85 * rad, dec: -3 * rad });
  const { visible: field } = frameStars(sky, 1440, 900, 6.5);
  const near = (x, y) => field.find((s) => Math.hypot(s.x - x, s.y - y) < 1);
  const sirius = near(413, 724);
  const rigel = near(838, 548);
  const betelgeuse = near(649, 254);
  assert.ok(sirius.brightness > rigel.brightness && rigel.brightness > betelgeuse.brightness);
  assert.ok(sirius.size > rigel.size && rigel.size > betelgeuse.size);
  assert.equal(betelgeuse.tint, 2);
  assert.equal(rigel.tint, 0);
  assert.ok(sirius.bright && rigel.bright && betelgeuse.bright);
  assert.ok(field.some((s) => !s.bright && s.brightness === 0.23));
});

test('long spikes can reach the viewport without enlarging star cores or faint stars', () => {
  const star = { x: (-750 / 720) * Math.tan(34 * rad), y: 0, magnitude: 2, bright: true, size: 40 };
  const sky = [star, { ...star, bright: false }];
  const frame = (scale) => frameStars(sky, 1440, 900, 6.5, undefined, scale).visible;
  assert.equal(frame(1).length, 0);
  assert.deepEqual(
    frame(2).map((s) => s.size),
    [40],
  );
});

test('the same field survives resizing, including near the celestial pole', () => {
  const sky = projectStars(catalog, { ra: 0, dec: Math.PI / 2 });
  const desktop = frameStars(sky, 1440, 900, 6.5).visible;
  const phone = frameStars(sky, 390, 844, 6.5).visible;
  const nearest = (stars, x, y) => stars.find((s) => Math.hypot(s.x - x, s.y - y) < 1);
  const polaris = nearest(desktop, 712, 461);
  const cropped = nearest(phone, 187, 433);
  assert.equal(cropped.phase, polaris.phase);
  assert.equal(cropped.frequency, polaris.frequency);
  assert.deepEqual(frameStars(sky, 1440, 900, 6.5).visible, desktop);
});

test('changing the magnitude limit only adds fainter points, retaining position and shimmer', () => {
  const sky = projectStars(catalog, { ra: 85 * rad, dec: -3 * rad });
  const original = frameStars(sky, 1440, 900, 6);
  const dense = frameStars(sky, 1440, 900, 6.5);
  assert.ok(dense.visible.length > original.visible.length);
  assert.deepEqual(
    dense.visible.filter((s) => s.magnitude <= 6),
    original.visible,
  );
  assert.ok(
    dense.visible
      .filter((s) => s.magnitude > 6)
      .every((s) => s.brightness < 0.23 && s.brightness > 0),
  );
  assert.deepEqual(dense.segments, []);
});

test('constellation segments reference catalogue stars and follow the same cutoff', () => {
  assert.equal(connections.byteLength, 692 * 5);
  const groups = new Set();
  for (let i = 0; i < connections.byteLength; i += 5) {
    assert.ok(connections.getUint16(i, true) < catalog.byteLength / 7);
    assert.ok(connections.getUint16(i + 2, true) < catalog.byteLength / 7);
    groups.add(connections.getUint8(i + 4));
  }
  assert.equal(groups.size, 88);
  assert.equal(names.length, 88);
  assert.equal(new Set(names.map((name) => name.code)).size, 88);
  for (const id of groups) {
    assert.match(names[id].zh, /座$/);
    assert.match(names[id].latin, /^[A-Z][a-zö]+( [A-Z][a-z]+)?$/);
  }
  const sky = projectStars(catalog, { ra: 85 * rad, dec: -3 * rad });
  const { visible, segments, focal } = frameStars(sky, 1440, 900, 6.5, connections);
  const sparse = frameStars(sky, 1440, 900, 3, connections);
  assert.ok(segments.length > sparse.segments.length && sparse.segments.length > 0);
  for (const endpoint of segments.flatMap(({ a, b }) => [a, b])) {
    if (endpoint.x >= 0 && endpoint.x <= 1440 && endpoint.y >= 0 && endpoint.y <= 900) {
      assert.ok(visible.some((s) => s.x === endpoint.x && s.y === endpoint.y));
    }
  }
  // Orion's belt runs from Alnitak to Alnilam to Mintaka.
  const belt = sparse.visible.filter((s) => Math.hypot(s.x - 738, s.y - 417) < 30);
  assert.deepEqual(
    belt.map((s) => s.magnitude),
    [2.25, 1.69, 1.74],
  );
  const beltLines = sparse.segments.filter(({ a, b }) =>
    [a, b].every((p) => belt.some((s) => s.x === p.x && s.y === p.y)),
  );
  assert.equal(beltLines.length, 2);
  const orion = beltLines[0].constellation;
  assert.deepEqual(names[orion], { code: 'Ori', zh: '猎户座', latin: 'Orion' });
  assert.equal(beltLines[1].constellation, orion);
  assert.ok(segments.filter((s) => s.constellation === orion).length > 2);
  for (const { a, b } of beltLines) {
    const x = ((a.x + b.x) / 2 - 720) / focal;
    const y = ((a.y + b.y) / 2 - 450) / focal;
    assert.equal(
      constellationAt(boundaries, boundaryView({ ra: 85 * rad, dec: -3 * rad }), x, y),
      orion,
    );
  }
});

test('labels avoid nearby lines, screen edges and the navigation rail', () => {
  const segments = [{ a: { x: 90, y: 62 }, b: { x: 210, y: 62 }, constellation: 1 }];
  assert.deepEqual(labelPosition(segments, 80, 100, 90, 40, 320, 200), { x: 98, y: 118 });
  const leftSide = labelPosition([], 195, 100, 70, 40, 400, 200, (x) => x < 200);
  assert.ok(leftSide.x + 70 < 200);
  const rightSide = labelPosition([], 205, 100, 70, 40, 400, 200, (x) => x >= 200);
  assert.ok(rightSide.x >= 200);
  for (const x of [0, 180, 380]) {
    for (const y of [0, 100, 200]) {
      const p = labelPosition(segments, x, y, 140, 40, 320, 200);
      assert.ok(p.x >= 10 && p.x + 140 <= 310);
      assert.ok(p.y >= 10 && p.y + 40 <= 190);
    }
  }
});

test('labels reject an inset boundary even when the four corners and centre are inside', () => {
  const notch = [
    { a: { x: 138, y: 0 }, b: { x: 138, y: 50 } },
    { a: { x: 138, y: 50 }, b: { x: 146, y: 50 } },
    { a: { x: 146, y: 50 }, b: { x: 146, y: 0 } },
  ];
  const inside = (x, y) => y > 50 || x < 138 || x > 146;
  const position = labelPosition([], 80, 100, 90, 40, 320, 200, inside, notch);
  assert.deepEqual(position, { x: 98, y: 118 });
  // A slanted line just grazing the corner also rules out the first choice.
  const diagonal = [{ a: { x: 154, y: 10 }, b: { x: 194, y: 50 } }];
  assert.deepEqual(labelPosition(diagonal, 80, 100, 90, 40, 320, 200), position);
});

test('long names clear narrow outlines and avoid the nearby drawn figure', () => {
  const vertical = (x) => ({ a: { x, y: 0 }, b: { x, y: 320 } });
  const edges = [vertical(180), vertical(220)];
  const p = labelPosition(
    [vertical(260)],
    200,
    150,
    120,
    40,
    400,
    320,
    (x) => x > 180 && x < 220,
    edges,
  );
  assert.ok(p.x + 120 + 8 < 180);
  assert.ok(p.x >= 10 && p.y >= 10 && p.y + 40 <= 310);
});

test('hover switches at sky boundaries even in blank sky with lines off', () => {
  const center = { ra: 85 * rad, dec: -3 * rad };
  const { focal } = frameStars([], 1440, 900, 3);
  const at = (x, y) =>
    names[constellationAt(boundaries, boundaryView(center), (x - 720) / focal, (y - 450) / focal)]
      .code;
  // On either side of the B1875 5.8333h meridian, over 50px from any drawn line.
  assert.equal(at(645, 506), 'Mon');
  assert.equal(at(646, 506), 'Ori');
  assert.equal(at(600, 360), 'Ori');
  // Orion meets Lepus at declination -11 degrees.
  assert.equal(at(720, 598), 'Ori');
  assert.equal(at(720, 599), 'Lep');
  assert.equal(at(413, 724), 'CMa');
});

test('Roman boundary table covers all figures, both poles and the zero-hour seam', () => {
  assert.equal(boundaries.length, 357);
  assert.equal(new Set(boundaries.map((row) => row.id)).size, 88);
  const at = (ra, dec) =>
    names[constellationAt(boundaries, boundaryView({ ra: ra * rad, dec: dec * rad }), 0, 0)].code;
  assert.equal(at(0, 90), 'UMi');
  assert.equal(at(0, -90), 'Oct');
  assert.equal(at(1.59, 0.7), 'Psc');
  assert.equal(at(1.61, 0.7), 'Psc');
  assert.equal(at(359.99, 0), at(0.01, 0));
});

test('lowering the limiting magnitude enlarges points gradually and the size slider scales them independently', () => {
  assert.equal(starScale(defaults), 1);
  const sparse = { ...defaults, magnitude: 3 };
  assert.ok(starScale(sparse) > starScale({ ...defaults, magnitude: 5 }));
  assert.ok(Math.abs(starScale(sparse) - 1.14) < 1e-8);
  assert.equal(starScale({ ...sparse, starSize: 150 }), starScale(sparse) * 1.5);
  assert.equal(starScale({ ...defaults, starSize: 50 }), 0.5);
});

test('hover eases in, fades out more slowly and reverses without jumping', () => {
  const half = hoverFade(0, true, 0.14);
  assert.deepEqual(half, { phase: 0.5, light: 0.5 });
  assert.ok(hoverFade(0, true, 0.07).light < 0.25);
  assert.ok(hoverFade(1, false, 0.28).light > 0);
  assert.deepEqual(hoverFade(half.phase, false, 0), half);
  const leaving = hoverFade(half.phase, false, 0.1);
  assert.ok(leaving.light < half.light);
  assert.deepEqual(hoverFade(leaving.phase, true, 0), leaving);
  assert.deepEqual(hoverFade(half.phase, true, 1), { phase: 1, light: 1 });
  assert.deepEqual(hoverFade(1, false, 0.55), { phase: 0, light: 0 });
});

test('lines and names start off and can be enabled independently', () => {
  assert.deepEqual(parseSettings({ lines: true }), { ...defaults, lines: true });
  assert.deepEqual(parseSettings({ labels: true }), { ...defaults, labels: true });
  assert.deepEqual(parseSettings({ milkyWay: false }), { ...defaults, milkyWay: false });
  assert.deepEqual(parseSettings(null), {
    magnitude: 6.5,
    lines: false,
    labels: false,
    spikeLength: 100,
    starSize: 100,
    twinkle: true,
    milkyWay: true,
    density: 100,
    speed: 100,
    length: 100,
  });
  assert.deepEqual(
    parseSettings({
      magnitude: 5.7,
      lines: false,
      labels: true,
      spikeLength: 0,
      starSize: 125,
      density: 200,
      speed: 0,
      length: Infinity,
      twinkle: 'no',
    }),
    {
      ...defaults,
      magnitude: 5.7,
      lines: false,
      labels: true,
      spikeLength: 0,
      starSize: 125,
      density: 200,
    },
  );
  assert.deepEqual(
    parseSettings({
      magnitude: 6.55,
      labels: 'yes',
      spikeLength: 101,
      starSize: 155,
      density: 124,
      length: 300,
      speed: '150',
    }),
    defaults,
  );
});

test('all sky outlines close, including at 24h, and projected edges agree with pointer hit tests', () => {
  const outlines = boundaryArcs(boundaries);
  assert.equal(outlines.size, 88);
  for (const [id, arcs] of outlines) {
    const ends = new Set();
    const toggle = (ra, dec) => {
      const key = [ra % 24, dec].join(',');
      if (!ends.delete(key)) ends.add(key);
    };
    for (const { ra1, ra2, dec1, dec2 } of arcs) {
      toggle(ra1, dec1);
      toggle(ra2, dec2);
    }
    assert.equal(ends.size, 0, names[id].code);
  }
  const view = boundaryView({ ra: 85 * rad, dec: -3 * rad });
  const orion = names.findIndex((n) => n.code === 'Ori');
  const paths = projectOutline(outlines.get(orion), view);
  for (const path of paths) {
    for (let i = 1; i < path.length; i++) {
      const a = path[i - 1],
        b = path[i];
      const x = (a.x + b.x) / 2,
        y = (a.y + b.y) / 2;
      // Sample just to either side of the actual polyline, within a quarter pixel.
      const scale = 0.0002 / Math.hypot(b.x - a.x, b.y - a.y);
      const dx = (b.y - a.y) * scale,
        dy = (a.x - b.x) * scale;
      const inside = (sign) =>
        constellationAt(boundaries, view, x + sign * dx, y + sign * dy) === orion;
      assert.notEqual(inside(1), inside(-1));
    }
  }
});
