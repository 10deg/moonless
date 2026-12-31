// The poetry index uses one lunar surface. Only the Sun and the observer move.
// All directions here are in the Moon's body-fixed frame.
function makeLunarSurface(canvas, map) {
  const rad = Math.PI / 180;
  const clamp = (x) => Math.max(0, Math.min(1, x));
  const mix = (a, b, p) => a + (b - a) * p;
  const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  const direction = (lon, lat) => [
    Math.cos(lon) * Math.cos(lat),
    Math.sin(lon) * Math.cos(lat),
    Math.sin(lat),
  ];
  // The Earth's illuminated face as seen from the Moon. Calibrate the
  // distance and viewing geometry at each end with Tsukikage's irradiance.
  const earthPhase = (a) => (Math.sin(a) - a * Math.cos(a)) / Math.PI;
  function pose(view) {
    return {
      lon: view.observer[0] * rad,
      lat: view.observer[1] * rad,
      sunLon: view.sun[0] * rad,
      sunLat: view.sun[1] * rad,
      roll: view.roll * rad,
      beam: view.transmission[0],
      highlight: view.transmission[1],
      earth: view.earthshineRatio / earthPhase(Math.acos(2 * view.illuminated - 1)),
    };
  }

  function travel(from, to, start) {
    // Follow the visible lunation through full Moon when crossing from
    // waxing to waning. Only camera roll wraps at the +/-180 degree seam.
    const turn = to.roll - from.roll;
    const roll = Math.atan2(Math.sin(turn), Math.cos(turn));
    const duration = 940 + 255 * Math.max(Math.abs(roll), Math.abs(to.sunLon - from.sunLon));
    function at(now) {
      if (now <= start) return from;
      if (now >= start + duration) return to;
      const t = (now - start) / duration;
      const p = t * t * (3 - 2 * t);
      return {
        lon: mix(from.lon, to.lon, p),
        lat: mix(from.lat, to.lat, p),
        sunLon: mix(from.sunLon, to.sunLon, p),
        sunLat: mix(from.sunLat, to.sunLat, p),
        roll: from.roll + roll * p,
        beam: mix(from.beam, to.beam, p),
        highlight: mix(from.highlight, to.highlight, p),
        earth: mix(from.earth, to.earth, p),
      };
    }
    return { at, end: start + duration };
  }

  // All phases share the same sky scale at the mean Earth–Moon distance.
  const meanAngularRadius = (map.meanAngularDiameter * rad) / 2;
  function matchingFocal(radius) {
    return radius / Math.tan(meanAngularRadius);
  }

  // Undo the compact packing in phases.py once. The stereographic chart
  // covers the near side plus the small strip revealed by libration.
  const { size, radius } = map;
  const packed = atob(map.samples);
  const field = (read) => Float32Array.from({ length: size * size }, (_, i) => read(2 * i));
  const albedo = field((i) => packed.charCodeAt(i) / 800);
  const east = field((i) => ((packed.charCodeAt(i + 1) >> 4) - 8) / 48);
  const north = field((i) => ((packed.charCodeAt(i + 1) & 15) - 8) / 48);
  function sample(field, i, fx, fy) {
    const a = mix(field[i], field[i + 1], fx);
    const b = mix(field[i + size], field[i + size + 1], fx);
    return mix(a, b, fy);
  }

  // Stack the same translucent inks as the static SVGs. Store premultiplied
  // colours so even the thinnest sunlit rim can meet the earthlit surface.
  function inks(layers) {
    const table = [[0, 0, 0, 0]];
    for (const layer of layers) {
      const [hex, alpha] = layer.slice(-2);
      const rgb = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
      table.push(table.at(-1).map((v, i) => mix(v, rgb[i] ?? 1, alpha)));
    }
    return table;
  }
  // Keep the broad colour steps but soften their thresholds. A cell can
  // change ink without flashing as light crosses a ridge.
  function shades(layers, steps, threshold, width) {
    const table = inks(layers);
    return Array.from({ length: steps + 1 }, (_, i) => {
      const k = layers.findIndex((layer, j) => i < threshold(layer, j) + width / 2);
      if (k < 0) return table.at(-1);
      const t = clamp(0.5 + (i - threshold(layers[k], k)) / width);
      return table[k].map((v, c) => mix(v, table[k + 1][c], t));
    });
  }
  const day = shades(map.day, 16 * map.day.length, (_, i) => 16 * (i + 0.5), 10);
  const soil = shades(map.night, 255, ([level]) => 800 * level, 8);
  const craters = map.craters.map(([lon, lat, r]) => ({
    axis: direction(lon * rad, lat * rad),
    r,
  }));
  const rims = map.rims.map((pair) => pair.map((d) => new Path2D(d)));
  const side = 80;
  canvas.width = canvas.height = side * 2;
  const ctx = canvas.getContext('2d');
  const frame = ctx.createImageData(canvas.width, canvas.height);
  const rgba = frame.data;

  // Fix the grain to the illustration grid, with a second, finer grid for
  // tiny ink flecks. Never reroll it during an animation.
  const cells = [];
  let seed = 1923;
  function noise() {
    seed = (Math.imul(1664525, seed) + 1013904223) >>> 0;
    return seed / 4294967296;
  }
  for (let j = 0; j < side; j++) {
    for (let i = 0; i < side; i++) {
      const x = (2 * i + 1) / side - 1;
      const y = (2 * j + 1) / side - 1;
      const z2 = 1 - x * x - y * y;
      if (z2 < 0) continue;
      const pixel = 8 * (j * canvas.width + i);
      cells.push({ x, y, z: Math.sqrt(z2), pixel, grain: noise() - 0.5, fleck: noise() });
    }
  }

  function draw(state) {
    const { lon, lat, sunLon, sunLat, roll } = state;
    const sun = direction(sunLon, sunLat);
    const front = direction(lon, lat);
    const up = direction(lon, lat + Math.PI / 2);
    const right = [-Math.sin(lon), Math.cos(lon), 0];
    const c = Math.cos(roll),
      s = Math.sin(roll);
    const u = right.map((v, i) => c * v + s * up[i]);
    const v = right.map((v, i) => s * v - c * up[i]);
    const phase = Math.acos(Math.max(-1, Math.min(1, dot(front, sun))));
    const fraction = (1 + Math.cos(phase)) / 2;
    const earth = clamp((state.earth * earthPhase(phase)) / 1.12e-4);
    // McEwen's lunar-Lambert law, as in Tsukikage. Exposure follows the
    // painted crescents, quarters, gibbous moons and full Moon.
    const a = phase / rad;
    const weight = clamp(1 + a * (-0.019 + a * (0.000242 - a * 0.00000146)));
    const exposure =
      25 -
      7 * clamp((fraction - 0.17) / 0.33) -
      2 * clamp((fraction - 0.5) / 0.2) -
      4 * clamp((fraction - 0.8) / 0.2);
    let flux = 0,
      mx = 0,
      my = 0;

    for (const { x, y, z, pixel, grain, fleck } of cells) {
      // Lift each screen sample onto the visible hemisphere, then turn it
      // into a fixed point on the Moon, independent of the light source.
      const X = x * u[0] + y * v[0] + z * front[0];
      const Y = x * u[1] + y * v[1] + z * front[1];
      const Z = x * u[2] + y * v[2] + z * front[2];
      const scale = radius / (1 + X);
      const tx = (size - 1) / 2 + Y * scale,
        ty = (size - 1) / 2 - Z * scale;
      const i = Math.floor(tx),
        j = Math.floor(ty),
        k = j * size + i;
      const reflectance = sample(albedo, k, tx - i, ty - j);
      const e = sample(east, k, tx - i, ty - j);
      const n = sample(north, k, tx - i, ty - j);
      const h = Math.sqrt(Math.max(1e-8, X * X + Y * Y));
      const nx = X + (Y * e + X * Z * n) / h;
      const ny = Y + (Y * Z * n - X * e) / h;
      const nz = Z - n * h;
      // N·L = 0 is the terminator. Small slopes catch sunlight along it,
      // but a mountain cannot be lit deep inside the geometric shadow.
      const horizon = X * sun[0] + Y * sun[1] + Z * sun[2];
      const incidence = Math.max(0, nx * sun[0] + ny * sun[1] + nz * sun[2]);
      const emission = Math.max(0.01, nx * front[0] + ny * front[1] + nz * front[2]);
      const light =
        incidence *
        (1 - weight + (2 * weight) / (incidence + emission)) *
        clamp((horizon + 0.055) / 0.09);
      const energy = 1 - Math.exp(-((exposure * reflectance * light) ** 1.17));
      const luma = energy * state.beam + energy ** 5 * state.highlight;
      const lit = luma < 0.00313 ? 12.92 * luma : 1.055 * luma ** (1 / 2.4) - 0.055;
      flux += lit;
      mx += x * lit;
      my += y * lit;
      const tone =
        9.5 * Math.max(0, (lit - 0.12) / 0.87) ** 1.45 +
        grain * 0.78 * clamp(lit / 0.2) +
        (z < 0.32 ? 0.88 * clamp((lit - 0.54) / 0.12) : 0);
      const index = Math.max(0, Math.min(day.length - 1, Math.round(tone * 16)));
      const ink = day[index];
      const shadow = soil[Math.round(800 * reflectance)];
      const transmission = (1 - ink[3]) * earth;
      const alpha = ink[3] + transmission * shadow[3];
      const r = alpha ? (ink[0] + transmission * shadow[0]) / alpha : 0;
      const g = alpha ? (ink[1] + transmission * shadow[1]) / alpha : 0;
      const b = alpha ? (ink[2] + transmission * shadow[2]) / alpha : 0;
      for (let sub = 0; sub < 4; sub++) {
        const off = pixel + 4 * ((sub & 1) + (sub >> 1) * canvas.width);
        rgba[off] = r;
        rgba[off + 1] = g;
        rgba[off + 2] = b;
        rgba[off + 3] = alpha * 255;
      }
      if (tone > 1.5 && fleck < 0.128) {
        const off = pixel + 4 * ((grain > 0 ? 1 : 0) + (fleck < 0.064 ? canvas.width : 0));
        const mark = fleck % 0.064 < 0.032 ? 248 : 140;
        for (let ch = 0; ch < 3; ch++) rgba[off + ch] = mix(rgba[off + ch], mark, 0.45);
      }
    }
    ctx.putImageData(frame, 0, 0);

    // Project the original broken crater outlines with the same camera.
    const angle = Math.atan2(dot(sun, u), -dot(sun, v));
    craters.forEach(({ axis, r }, i) => {
      const facing = dot(axis, front);
      const visible = clamp(dot(axis, sun) * 9) * clamp(facing * 5);
      if (!visible) return;
      const x = dot(axis, u),
        y = dot(axis, v);
      const phi = Math.atan2(y, x);
      const size = (r * side * 1.32 + 0.56) / 8;
      const [shadow, rim] = rims[i % rims.length];
      ctx.save();
      ctx.translate(side * (1 + x), side * (1 + y));
      ctx.rotate(phi);
      ctx.scale(size * Math.max(0.4, facing), size);
      ctx.rotate(angle - phi);
      ctx.globalAlpha = visible * 0.44;
      ctx.fillStyle = '#686b76';
      ctx.fill(shadow);
      ctx.globalAlpha = visible * 0.84;
      ctx.fillStyle = '#fffdf3';
      ctx.fill(rim);
      ctx.restore();
    });
    return {
      roll,
      lightX: flux ? mx / flux : 0,
      lightY: flux ? my / flux : 0,
      strength: Math.sqrt(fraction / 0.71),
    };
  }
  return { pose, travel, draw, matchingFocal };
}
