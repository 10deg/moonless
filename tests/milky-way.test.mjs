import assert from 'node:assert/strict';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';
import { galacticView, milkyWayFrame, renderMilkyWay, surveyPoint } from '../src/lib/milky-way.ts';
import { frameStars } from '../src/lib/stars.ts';

const rad = Math.PI / 180;
const center = galacticView({ ra: 266.405 * rad, dec: -28.936 * rad });

test('the Galactic centre and poles agree with the star camera', () => {
  assert.ok(Math.abs(center.forward.x - 1) < 1e-6);
  assert.ok(Math.abs(center.forward.z) < 1e-5);
  assert.ok(center.right.z > 0 && center.down.z < 0);
  const { focal } = frameStars([], 1440, 900, 6.5);
  for (const sign of [-1, 1]) {
    const pole = galacticView({ ra: (102.85948 + sign * 90) * rad, dec: sign * 27.12825 * rad });
    assert.ok(Math.abs(pole.forward.z - sign) < 1e-6);
    assert.equal(surveyPoint(pole, 0, 0), undefined);
    assert.equal(milkyWayFrame(pole, 1440, 900, focal), undefined);
  }
});

test('the Galactic centre maps to the same survey coordinates when seen off centre', () => {
  const ra = 266.405 * rad,
    dec = -28.936 * rad;
  const offset = galacticView({ ra: ra + 0.2, dec });
  const along = Math.cos(dec) * Math.cos(0.2);
  const depth = along * Math.cos(dec) + Math.sin(dec) ** 2;
  const x = (Math.cos(dec) * Math.sin(0.2)) / depth;
  const y = ((along - Math.cos(dec)) * Math.sin(dec)) / depth;
  const { u, v } = surveyPoint(center, 0, 0);
  assert.ok(Math.abs(u - 2047.5) < 0.01 && Math.abs(v - 255.5) < 0.01);
  const other = surveyPoint(offset, x, y);
  assert.ok(Math.hypot(other.u - u, other.v - v) < 1e-8);
});

test('the Galactic anticentre interpolates across both edges of the survey', () => {
  const survey = new Uint8ClampedArray(4096 * 512 * 4);
  for (const row of [255, 256]) {
    survey[4 * row * 4096 + 1] = 200;
    survey[4 * (row * 4096 + 4095) + 1] = 40;
  }
  const anticentre = galacticView({ ra: 86.405 * rad, dec: 28.936 * rad });
  const frame = milkyWayFrame(anticentre, 1, 1, 1067);
  const [red, green, blue, alpha] = renderMilkyWay(frame, survey);
  assert.equal(red, green);
  assert.equal(green, blue);
  // Both edges must contribute, regardless of the display exposure.
  for (const row of [255, 256]) survey[4 * row * 4096 + 1] = 40;
  const dim = renderMilkyWay(frame, survey)[3];
  for (const row of [255, 256]) {
    survey[4 * row * 4096 + 1] = 200;
    survey[4 * (row * 4096 + 4095) + 1] = 200;
  }
  const bright = renderMilkyWay(frame, survey)[3];
  assert.ok(dim < alpha && alpha < bright);
  assert.ok(Math.abs(alpha - (dim + bright) / 2) <= 1);
});

test('large screens bound the static layer without changing the field of view', () => {
  const { focal } = frameStars([], 3840, 2160, 6.5);
  const frame = milkyWayFrame(center, 3840, 2160, focal);
  assert.equal(frame.width, 1920);
  assert.equal(frame.height, 1080);
  assert.equal(frame.focal, focal / 2);
  assert.equal(milkyWayFrame(center, 0, 900, focal), undefined);
});

test('the Gaia layer and simulated stars are reproducible and stable on resize', async () => {
  const file = fileURLToPath(new URL('../src/data/gaia.webp', import.meta.url));
  const { data, info } = await sharp(file)
    .ensureAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });
  assert.deepEqual([info.width, info.height], [4096, 512]);
  const survey = new Uint8ClampedArray(data.buffer, data.byteOffset, data.byteLength);
  const frame = milkyWayFrame(center, 401, 223, 1067);
  const pixels = renderMilkyWay(frame, survey);
  assert.equal(pixels.length, 401 * 223 * 4);
  assert.deepEqual(renderMilkyWay(frame, survey), pixels);
  const alpha = pixels.filter((_, i) => i % 4 === 3);
  assert.ok(pixels.every((value, i) => i % 4 === 3 || value === pixels[i - (i % 4)]));
  const mean = alpha.reduce((sum, a) => sum + a, 0) / alpha.length;
  assert.ok(mean > 4 && mean < 9);
  assert.ok(alpha.some((a) => a > 10));
  assert.ok(alpha.some((a) => a < 2));
  const narrow = renderMilkyWay({ ...frame, width: 201 }, survey);
  for (let y = 0; y < 223; y++) {
    const start = (y * 401 + 101) * 4;
    assert.deepEqual(
      narrow.subarray((y * 201 + 1) * 4, (y * 201 + 200) * 4),
      pixels.subarray(start, start + 199 * 4),
    );
  }
});
