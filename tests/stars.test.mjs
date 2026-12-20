import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { frameStars, projectStars, randomDirection } from '../src/lib/stars.ts';
import { defaults, parseSettings } from '../src/lib/sky-settings.ts';

const bytes = readFileSync(new URL('../src/data/hipparcos.bin', import.meta.url));
const catalog = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
const pairs = readFileSync(new URL('../src/data/constellations.bin', import.meta.url));
const connections = new DataView(pairs.buffer, pairs.byteOffset, pairs.byteLength);
const rad = Math.PI / 180;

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
  assert.equal(connections.byteLength, 692 * 4);
  for (let i = 0; i < connections.byteLength; i += 2) {
    assert.ok(connections.getUint16(i, true) < catalog.byteLength / 7);
  }
  const sky = projectStars(catalog, { ra: 85 * rad, dec: -3 * rad });
  const { visible, segments } = frameStars(sky, 1440, 900, 6.5, connections);
  const sparse = frameStars(sky, 1440, 900, 3, connections);
  assert.ok(segments.length > sparse.segments.length && sparse.segments.length > 0);
  for (const endpoint of segments.flat()) {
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
  assert.equal(
    sparse.segments.filter((line) =>
      line.every((p) => belt.some((s) => s.x === p.x && s.y === p.y)),
    ).length,
    2,
  );
});

test('defaults preserve the original effects and invalid stored settings fall back individually', () => {
  assert.deepEqual(parseSettings(null), {
    magnitude: 6.5,
    lines: false,
    spikes: true,
    twinkle: true,
    density: 100,
    speed: 100,
    length: 100,
  });
  assert.deepEqual(
    parseSettings({
      magnitude: 5.7,
      lines: true,
      spikes: false,
      density: 200,
      speed: 0,
      length: Infinity,
      twinkle: 'no',
    }),
    { ...defaults, magnitude: 5.7, lines: true, spikes: false, density: 200 },
  );
  assert.deepEqual(
    parseSettings({ magnitude: 6.55, density: 124, length: 300, speed: '150' }),
    defaults,
  );
});
