import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { runInNewContext } from 'node:vm';
import sharp from 'sharp';
import { phases as menuPhases, readMoonView, saveMoonView } from '../src/lib/blog-moon.ts';
import { frameStars, skyFocalLength } from '../src/lib/stars.ts';

const read = (file) =>
  readFileSync(new URL('../design/moonlit-water/' + file, import.meta.url), 'utf8');
const views = JSON.parse(read('phases.json'));
const terrain = JSON.parse(read('surface.json'));
const phases = ['new', ...menuPhases];

test('the archive and individual poem menus share one saved moon view', (t) => {
  const original = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
  t.after(() => {
    if (original) Object.defineProperty(globalThis, 'localStorage', original);
    else delete globalThis.localStorage;
  });
  const preferences = new Map();
  Object.defineProperty(globalThis, 'localStorage', {
    configurable: true,
    value: {
      getItem: (key) => preferences.get(key),
      setItem: (key, value) => preferences.set(key, value),
    },
  });
  const key = 'moonless:blog-moon';
  assert.deepEqual(readMoonView(), { hemisphere: 'south', phase: 'waxing-gibbous' });
  for (const hemisphere of ['north', 'south']) {
    for (const phase of menuPhases) {
      preferences.set(key, hemisphere + '/' + phase);
      assert.deepEqual(readMoonView(), { hemisphere, phase });
    }
  }
  preferences.set(key, 'north/new/true');
  assert.deepEqual(readMoonView(), { hemisphere: 'north', phase: 'waxing-gibbous' });
  assert.equal(preferences.get(key), 'north/waxing-gibbous');
  const poem = readMoonView();
  for (const last of menuPhases) {
    saveMoonView('south/' + last, 'works');
    const next = readMoonView('works', true);
    assert.notEqual(next.phase, last);
    assert.ok(menuPhases.includes(next.phase));
    assert.equal(next.hemisphere, 'south');
    assert.deepEqual(readMoonView('works'), next);
    assert.deepEqual(readMoonView(), poem);
  }
  delete globalThis.localStorage;
  saveMoonView('south/last-quarter');
  saveMoonView('north/full', 'works');
  assert.equal(readMoonView('works', true).hemisphere, 'north');
  assert.deepEqual(readMoonView(), { hemisphere: 'south', phase: 'last-quarter' });
});

// Capture the same pixel grid used by the poetry pages, before CSS projection.
function globe(map = terrain) {
  const create = runInNewContext(
    [read('contours.js'), read('terminator.js'), 'makeLunarSurface'].join('\n'),
    { atob, Math },
  );
  let pixels;
  const ctx = {
    createImageData: (w, h) => ({ data: new Uint8ClampedArray(w * h * 4) }),
    putImageData: (frame) => {
      pixels = frame.data;
    },
  };
  const canvas = { getContext: () => ctx };
  const surface = create(canvas, map);
  return {
    ...surface,
    pixels: () => pixels,
    centreAlpha: () => pixels[4 * ((canvas.height / 2) * canvas.width + canvas.width / 2) + 3],
  };
}

test('the illustrated Moon subtends its mean angular diameter across layouts', () => {
  const { matchingFocal } = globe();
  const meanDiameter = (360 / Math.PI) * Math.asin(1737.4 / 384400);
  for (const [w, h, diameter] of [
    [390, 844, 64],
    [843, 881, 100],
    [1440, 900, 103],
    [2560, 1440, 164],
  ]) {
    const camera = { focal: matchingFocal(diameter / 2) };
    const { focal } = frameStars([], w, h, 6.5, undefined, 1, 1, camera);
    assert.ok(focal > skyFocalLength(w, h));
    const angle = (360 / Math.PI) * Math.atan(diameter / (2 * focal));
    assert.ok(Math.abs(angle - meanDiameter) < 1e-8);
  }
});

test('the background retains highlight levels and paints one colour per grid cell', () => {
  const { pose, draw, pixels } = globe();
  for (const [key, view] of Object.entries(views)) {
    if (key.endsWith('/new')) continue;
    draw(pose(view));
    const rgba = pixels();
    const words = new Uint32Array(rgba.buffer);
    const levels = new Set();
    for (let y = 0; y < 160; y += 2) {
      for (let x = 0; x < 160; x += 2) {
        const i = y * 160 + x;
        assert.equal(words[i], words[i + 1], key);
        assert.equal(words[i], words[i + 160], key);
        assert.equal(words[i], words[i + 161], key);
        if (rgba[4 * i + 3] === 255 && rgba[4 * i + 1] > 190) levels.add(rgba[4 * i + 1]);
      }
    }
    assert.ok(levels.size >= 20 && Math.max(...levels) < 245, key);
  }
});

test('a uniform albedo at opposition has no painted crater shadows or grain', () => {
  const map = JSON.parse(read('surface.json'));
  const data = Buffer.from(map.samples, 'base64');
  for (let i = 0; i < data.length; i += 2) data[i] = 110;
  map.samples = data.toString('base64');
  const { draw, pose, pixels } = globe(map);
  const state = pose(views['north/full']);
  draw({ ...state, sunLon: state.lon, sunLat: state.lat });
  const colours = new Set(new Uint32Array(pixels().buffer));
  assert.ok(colours.delete(0));
  assert.equal(colours.size, 1);
});

test('each night view puts the bright limb on the great circle towards the Sun', () => {
  const { pose, draw, matchingFocal } = globe();
  const rad = Math.PI / 180;
  for (const [key, view] of Object.entries(views)) {
    const state = pose(view);
    const light = draw(state);
    const moon = view.altitude * rad;
    const sun = view.sunAltitude * rad;
    const delta = (view.sunAzimuth - view.moonAzimuth) * rad;
    assert.ok(view.altitude > view.angularDiameter / 2 && sun < 0, key);
    assert.ok(state.apparentAltitude > moon && state.verticalScale < 1, key);
    // The refracted Moon floats about two mean diameters above the water.
    const gap = matchingFocal(50) * Math.tan(state.apparentAltitude);
    assert.ok(gap > 200 && gap < 210, key);
    const right = Math.cos(sun) * Math.sin(delta);
    const up = Math.cos(moon) * Math.sin(sun) - Math.sin(moon) * Math.cos(sun) * Math.cos(delta);
    const angle = (view.brightLimb + view.roll) * rad;
    assert.ok(Math.cos(angle - Math.atan2(right, up)) > Math.cos(0.01 * rad), key);
    assert.ok(Math.abs(light.sunAltitude - sun) < 0.01 * rad, key);
    assert.ok(Math.cos(light.relativeAzimuth - delta) > Math.cos(0.01 * rad), key);
  }
});

test('the low sky follows the solar bearing on phones and desktops', async () => {
  const { pose, draw, matchingFocal, horizonWindow } = globe();
  const atlas = readFileSync(new URL('../design/moonlit-water/horizon.webp', import.meta.url));
  const { data, info } = await sharp(atlas)
    .removeAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });
  for (const [width, height, x, radius] of [
    [320, 219, 200, 25],
    [390, 280, 259, 32],
    [480, 290, 319, 33],
    [1440, 490, 1030, 51],
  ]) {
    const scene = { width, height, x, focal: matchingFocal(radius) };
    for (const [key, view] of Object.entries(views)) {
      if (key.endsWith('/new')) continue;
      const light = draw(pose(view));
      const field = horizonWindow(scene, light);
      const start = (info.width - 1) / 2 + field.offset;
      const end = start + field.span;
      assert.ok(start >= 0 && end < info.width, key);
      // Inspect the actual atlas half a degree above the sea.
      const row = (Math.round(field.index) + 1) * (info.height / 15) - 5;
      const pixel = (x, channel) => data[(row * info.width + Math.round(x)) * 3 + channel];
      if (key.endsWith('crescent')) {
        const waxing = key.endsWith('waxing-crescent');
        const direction = waxing === key.startsWith('north/') ? 1 : -1;
        assert.equal(view.moonAzimuth > 180, waxing, key);
        assert.ok(view.illuminated < 0.06 && light.lightY > 0, key);
        assert.equal(Math.sign(light.lightX), direction, key);
        assert.equal(Math.sign(field.side), direction, key);
        assert.ok(direction * (pixel(end, 0) - pixel(start, 0)) > 0, key);
      } else {
        assert.ok(field.side === 0, key);
        assert.ok(pixel(start, 2) > pixel(start, 0), key);
        if (key.endsWith('/full')) assert.ok(Math.cos(light.relativeAzimuth) < -0.99, key);
        else assert.equal(field.index, 14, key);
      }
    }
  }
});

test('phase and hemisphere transitions keep the same star camera until layout changes', () => {
  let Water;
  runInNewContext(read('moonlit-water.js'), {
    customElements: { get: () => undefined, define: (_, ctor) => (Water = ctor) },
    document: { baseURI: 'https://example.org/' },
    matchMedia: () => ({ matches: false }),
    HTMLElement: class {},
    Image: class {},
    URL,
    Event,
  });
  const surface = globe();
  const events = [];
  const scene = Object.assign(Object.create(Water.prototype), {
    surface,
    radius: 50,
    pose: surface.pose(views['north/waxing-crescent']),
    glow: { style: {} },
    disc: { style: {} },
    tide: { draw: (_, __, radius) => (scene.reflectionRadius = radius) },
    dispatchEvent: (event) => events.push(event.type),
  });
  scene.updateSky();
  const camera = scene.skyCamera;
  for (const key of ['north/waning-gibbous', 'south/waning-gibbous', 'south/full']) {
    scene.motion = surface.travel(scene.pose, surface.pose(views[key]), 0);
    const { end } = scene.motion;
    scene.advance(end / 2);
    assert.equal(scene.skyCamera, camera);
    scene.advance(end);
    scene.drawWater();
    const scale = views[key].angularDiameter / terrain.meanAngularDiameter;
    assert.equal(scene.reflectionRadius, scene.radius * scale);
    assert.ok(scene.glow.style.transform.endsWith(`scale(${scale})`));
    scene.updateSky();
    assert.equal(scene.skyCamera, camera);
  }
  assert.deepEqual(events, ['skyprojectionchange']);
  scene.radius = 32;
  scene.updateSky();
  assert.ok(scene.skyCamera.focal < camera.focal);
  assert.deepEqual(events, ['skyprojectionchange', 'skyprojectionchange']);
});

test('the animated surface agrees with the Tsukikage lighting and reflection at every menu stop', () => {
  const { pose, draw } = globe();
  for (const [key, view] of Object.entries(views)) {
    if (key.endsWith('/new')) continue;
    const { strength, lightX, lightY, roll } = draw(pose(view));
    const [x, y] = view.light;
    const dx = x * Math.cos(roll) - y * Math.sin(roll);
    const dy = x * Math.sin(roll) + y * Math.cos(roll);
    assert.ok(Math.abs(strength ** 2 * 0.71 - view.illuminated) < 1e-6, key);
    assert.ok(Math.hypot(lightX - dx, lightY - dy) < 0.03, key);
  }
});

test('the terminator reveals a bright centre between two earthlit crescents', () => {
  const { pose, travel, draw, centreAlpha } = globe();
  for (const side of ['north', 'south']) {
    const from = pose(views[side + '/waxing-crescent']);
    const to = pose(views[side + '/waning-crescent']);
    const motion = travel(from, to, 0);
    const alpha = [];
    let lastX = Infinity;
    for (let i = 0; i <= 16; i++) {
      const { lightX } = draw(motion.at((motion.end * i) / 16));
      const x = side === 'north' ? lightX : -lightX;
      assert.ok(x < lastX, side);
      if (i) assert.ok(lastX - x < 0.19, side);
      lastX = x;
      alpha.push(centreAlpha());
    }
    // Dissolving the two endpoint images could never light this pixel.
    assert.ok(alpha[0] > 0 && alpha[0] < 100, side);
    assert.equal(alpha[8], 255, side);
    assert.ok(alpha[16] > 0 && alpha[16] < 100, side);
  }
});

test('southern Moon turns across the roll seam and can be redirected in flight', () => {
  const { pose, travel } = globe();
  const from = pose(views['south/waxing-gibbous']);
  const to = pose(views['south/waning-gibbous']);
  const motion = travel(from, to, 0);
  const now = motion.end / 2;
  const mid = motion.at(now);
  assert.ok(Math.abs(mid.roll) > 0.9 * Math.PI);
  const turnBack = travel(mid, from, now);
  assert.deepEqual(turnBack.at(now), mid);
  assert.deepEqual(turnBack.at(turnBack.end), from);
});

async function disc(key) {
  const svg = readFileSync(new URL(`../public/moon-phases/${key}.svg`, import.meta.url));
  return sharp(svg).resize(80, 80).ensureAlpha().raw().toBuffer();
}

test('each preset has comparable illumination at both sites', () => {
  assert.equal(Object.keys(views).length, 2 * phases.length);
  for (const phase of phases) {
    const north = views['north/' + phase];
    const south = views['south/' + phase];
    assert.ok(north.latitude > 0 && south.latitude < 0, phase);
    assert.ok(Math.abs(north.illuminated - south.illuminated) < 0.03, phase);
  }
});

test('the night side retains terrain on crescents and fades with Earth irradiance', async () => {
  for (const side of ['north', 'south']) {
    for (const sequence of [
      ['waxing-crescent', 'first-quarter', 'waxing-gibbous'],
      ['waning-crescent', 'last-quarter', 'waning-gibbous'],
    ]) {
      let previousBrightness = Infinity;
      let previousIrradiance = Infinity;
      for (const phase of sequence) {
        const key = `${side}/${phase}`;
        const view = views[key];
        const pixels = await disc(key);
        const angle = ((view.brightLimb + view.roll) * Math.PI) / 180;
        // The same cap opposite the bright limb is in shadow in all three views.
        const samples = [];
        for (let i = 0; i < 80 * 80; i++) {
          const x = ((i % 80) - 39.5) / 40;
          const y = (Math.floor(i / 80) - 39.5) / 40;
          if (Math.hypot(x, y) > 0.92 || x * Math.sin(angle) - y * Math.cos(angle) > -0.68)
            continue;
          samples.push((pixels[i * 4 + 2] * pixels[i * 4 + 3]) / 255);
        }
        const mean = samples.reduce((sum, b) => sum + b, 0) / samples.length;
        assert.ok(mean > 0 && mean < previousBrightness, key);
        assert.ok(view.earthshineRatio > 0 && view.earthshineRatio < previousIrradiance, key);
        previousBrightness = mean;
        previousIrradiance = view.earthshineRatio;
        if (phase.endsWith('crescent')) {
          assert.ok(mean > 15 && mean < 50, key);
          assert.ok(Math.max(...samples) - Math.min(...samples) > 12, key);
        }
      }
    }
    assert.ok(views[side + '/full'].earthshineRatio < 1e-7);
  }
});

test('the painted disc and the reflection agree on which side is lit', async () => {
  for (const [key, view] of Object.entries(views)) {
    const pixels = await disc(key);
    assert.equal(pixels[3], 0, key);
    const earthOnly = key.endsWith('/new');
    let flux = 0,
      x = 0,
      y = 0;
    for (let i = 0; i < 80 * 80; i++) {
      // Only the bright limb drives the glints. The translucent earthshine
      // has its own display exposure and must not pull them towards centre.
      if (!earthOnly && pixels[i * 4 + 3] < 128) continue;
      const light = (pixels[i * 4] * pixels[i * 4 + 3]) / 255 ** 2;
      flux += light;
      x += (light * ((i % 80) + 0.5 - 40)) / 40;
      y += (light * (Math.floor(i / 80) + 0.5 - 40)) / 40;
    }
    if (earthOnly) {
      assert.deepEqual(view.light, [0, 0]);
      assert.ok(flux > 0 && flux < 0.1 * Math.PI * 40 ** 2, key);
      continue;
    }
    const [east, south] = view.light;
    const roll = (view.roll * Math.PI) / 180;
    const dx = east * Math.cos(roll) - south * Math.sin(roll);
    const dy = east * Math.sin(roll) + south * Math.cos(roll);
    // Palette quantisation shifts the centre by up to two of the 80 cells.
    assert.ok(Math.hypot(x / flux - dx, y / flux - dy) < 0.05, key);
    if (!key.endsWith('/full')) {
      const waxing = key.includes('waxing') || key.endsWith('/first-quarter');
      assert.equal(x > 0, waxing === key.startsWith('north/'), key);
    }
  }
});
