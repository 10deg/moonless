// The poetry index uses one lunar surface. Only the Sun and the observer move.
// Trace the light in the Moon's body-fixed frame, then project it onto the
// observer's horizon. Angles inside the renderer are in radians.
function makeLunarSurface(canvas, map) {
  const rad = Math.PI / 180;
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
    const altitude = view.altitude * rad;
    const sunAltitude = view.sunAltitude * rad;
    const bearing = (view.sunAzimuth - view.moonAzimuth) * rad;
    const phase = Math.acos(2 * view.illuminated - 1);
    const separation = Math.acos(
      Math.sin(altitude) * Math.sin(sunAltitude) +
        Math.cos(altitude) * Math.cos(sunAltitude) * Math.cos(bearing),
    );
    return {
      altitude,
      apparentAltitude: view.apparentAltitude * rad,
      verticalScale: view.verticalScale,
      scale: view.angularDiameter / map.meanAngularDiameter,
      // The small third angle of the observer–Moon–Sun triangle. Keep
      // the finite distance correction when moving between two views.
      parallax: Math.PI - phase - separation,
      twilight: Math.max(-18 * rad, sunAltitude),
      east: view.light[0],
      south: view.light[1],
      lon: view.observer[0] * rad,
      lat: view.observer[1] * rad,
      sunLon: view.sun[0] * rad,
      sunLat: view.sun[1] * rad,
      roll: view.roll * rad,
      beam: view.transmission[0],
      highlight: view.transmission[1],
      earth: earthPhase(phase) < 1e-9 ? 1e-4 : view.earthshineRatio / earthPhase(phase),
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
        altitude: mix(from.altitude, to.altitude, p),
        apparentAltitude: mix(from.apparentAltitude, to.apparentAltitude, p),
        verticalScale: mix(from.verticalScale, to.verticalScale, p),
        scale: mix(from.scale, to.scale, p),
        parallax: mix(from.parallax, to.parallax, p),
        twilight: mix(from.twilight, to.twilight, p),
        east: mix(from.east, to.east, p),
        south: mix(from.south, to.south, p),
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

  // The Poems atlas is centred on the Sun. Project both screen edges into
  // its azimuth columns at the same focal length used for the Moon and stars.
  function horizonWindow({ x, width, height, focal }, light) {
    const degrees = 1 / rad;
    const left = Math.atan(-x / focal);
    const right = Math.atan((width - x) / focal);
    const top = Math.atan(height / focal) * degrees;
    // In transit, a change of camera roll can sweep the Sun over the horizon.
    // Limit the exposure to the two night views to avoid a daylight flash.
    const depression = -Math.min(light.sunAltitude, light.twilight) * degrees;
    const az = light.relativeAzimuth;
    return {
      index: Math.max(0, Math.min(14, depression - 4)),
      offset: (left - az) * degrees,
      span: (right - left) * degrees,
      elevation: Math.min(4, top),
      // The horizontal component determines the falloff away from the Sun.
      // No warm side-lighting at night or when facing the antisolar sky.
      side: Math.sin(az) * Math.max(0, Math.cos(az)) * clamp((18 - depression) / 5),
    };
  }

  // Undo the compact packing in phases.py once. The stereographic chart
  // covers the near side plus the small strip revealed by libration.
  const { size, radius } = map;
  const side = 80;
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
  function shades(layers, steps, threshold, interval) {
    const table = inks(layers);
    return Array.from({ length: steps + 1 }, (_, i) => {
      const width = typeof interval === 'function' ? interval(i) : interval;
      const k = layers.findIndex((layer, j) => i < threshold(layer, j) + width / 2);
      if (k < 0) return table.at(-1);
      const t = clamp(0.5 + (i - threshold(layers[k], k)) / width);
      return table[k].map((v, c) => mix(v, table[k + 1][c], t));
    });
  }
  // Keep the translucent steps intact. Above the first opaque ink use
  // every intermediate colour, so bright terrain doesn't fall on plateaus.
  const opaque = 4;
  const day = shades(
    map.day,
    16 * map.day.length,
    (_, i) => 16 * (i + 0.5),
    (i) => (i < 16 * opaque ? 10 : 16),
  );
  const white = 9.5 * (0.88 / 0.87) ** 1.45;
  const highlightScale = (map.day.length - opaque) / (white - opaque);
  // Average the albedo footprint for earthshine only. Small cells on the
  // dark side otherwise flash between inks as libration moves the map.
  const soil = shades(map.night, 1020, ([level]) => 3200 * level, 64);
  let darkMap = albedo;
  for (const stride of [1, size]) {
    const input = darkMap;
    darkMap = input.map((v, i) => {
      const pos = stride === 1 ? i % size : Math.floor(i / size);
      return pos === 0 || pos === size - 1 ? v : (input[i - stride] + v + input[i + stride]) / 3;
    });
  }
  canvas.width = canvas.height = side * 2;
  const ctx = canvas.getContext('2d');
  const frame = ctx.createImageData(canvas.width, canvas.height);
  const rgba = frame.data;

  // Replicate each ink cell into a 2×2 block. CSS can then interpolate
  // distance and refraction at the edges without blurring the whole cell.
  const words = new Uint32Array(rgba.buffer);
  const cells = [];
  for (let j = 0; j < side; j++) {
    for (let i = 0; i < side; i++) {
      const x = (2 * i + 1) / side - 1;
      const y = (2 * j + 1) / side - 1;
      const z2 = 1 - x * x - y * y;
      if (z2 < 0) continue;
      cells.push({
        index: j * side + i,
        first: 2 * (j * canvas.width + i),
        x,
        y,
        z: Math.sqrt(z2),
      });
    }
  }

  // At the limb a single cell spans many surface normals. A point a
  // quarter cell in from the tangent gives a finite representative cosine.
  const grazing = Math.sqrt(1 - (1 - 0.5 / side) ** 2);
  const coverage = contourGrid(side, cells);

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
      40 +
      100 * clamp((0.17 - fraction) / 0.13) -
      19 * clamp((fraction - 0.17) / 0.33) -
      5 * clamp((fraction - 0.5) / 0.2) -
      4 * clamp((fraction - 0.8) / 0.2);
    let flux = 0,
      mx = 0,
      my = 0;

    const sx = dot(sun, u),
      sy = dot(sun, v),
      sz = dot(front, sun);
    // Project the transition width with the Sun. At zero phase angle
    // the entire visible disc is lit, including cells at the silhouette.
    const gateWidth = 0.055 + 0.035 * Math.sin(phase);
    const cover = coverage(sx, sy, sz);
    for (const { index: cell, first, rim, x, y, z } of cells) {
      if (cover[cell] < 0) continue;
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
      // Use the same normal for both directions. Near the silhouette
      // a nearly edge-on slope otherwise makes the ratio singular.
      const view = nx * front[0] + ny * front[1] + nz * front[2];
      const correction = Math.max(0, grazing - view);
      const norm = Math.sqrt(nx * nx + ny * ny + nz * nz + correction * (2 * view + correction));
      const emission = (view + correction) / norm;
      let incidence = Math.max(
        0,
        (nx * sun[0] + ny * sun[1] + nz * sun[2] + correction * sz) / norm,
      );
      const amount = cover[cell];
      // Keep the original lighting for the interior. Only a crescent's rim
      // or a partly lit cell may need light from beyond its dark centre.
      const edge = amount > 0 ? (rim ? 1 : clamp((1 - amount) * 2)) : 0;
      if (edge && sz < 0) {
        const limb = (sx * x + sy * y) * clamp(-sz * 2) * 0.34;
        incidence = Math.max(incidence, limb * edge * (rim ? 1 : clamp(1.5 - z * z * side * 0.24)));
      }
      const light =
        incidence *
        (1 - weight + (2 * weight) / (incidence + emission)) *
        Math.max(edge, clamp((horizon + 0.055) / gateWidth));
      // Roll off only strong illumination before the exponential saturates.
      // The shoulder has unit slope at its join and retains albedo differences.
      const power = (exposure * reflectance * light) ** 1.17;
      const energy = 1 - Math.exp(-(power <= 1 ? power : 1 + 2.5 * Math.log1p((power - 1) / 2.5)));
      const luma = energy * state.beam + energy ** 5 * state.highlight;
      const lit = luma < 0.00313 ? 12.92 * luma : 1.055 * luma ** (1 / 2.4) - 0.055;
      const beam = lit * amount;
      flux += beam;
      mx += x * beam;
      my += y * beam;
      // Leave the brightest ink for unit luminance, even above the atmosphere.
      const level = 9.5 * Math.max(0, (lit - 0.12) / 0.87) ** 1.45;
      const tone = level <= opaque ? level : opaque + (level - opaque) * highlightScale;
      const index = Math.max(0, Math.min(day.length - 1, Math.round(tone * 16)));
      const ink = day[index];
      const shadow = soil[Math.round(3200 * sample(darkMap, k, tx - i, ty - j))];
      const opacity = ink[3] * amount;
      const transmission = (1 - opacity) * earth;
      const alpha = opacity + transmission * shadow[3];
      const pixel = 4 * first;
      for (let channel = 0; channel < 3; channel++)
        rgba[pixel + channel] = alpha
          ? (ink[channel] * amount + transmission * shadow[channel]) / alpha
          : 0;
      rgba[pixel + 3] = alpha * 255;
      words[first + 1] =
        words[first + canvas.width] =
        words[first + canvas.width + 1] =
          words[first];
    }
    ctx.putImageData(frame, 0, 0);

    const angle = Math.atan2(sx, -sy);
    // Rotate the bright limb's tangent (right, up) and the line of sight
    // into a local horizontal frame. Positive relative azimuth is right.
    // This also works when the Sun passes behind us during a phase change.
    const separation = Math.PI - phase - state.parallax;
    const across = Math.sin(separation) * Math.sin(angle);
    const upward = Math.sin(separation) * Math.cos(angle);
    const forward = Math.cos(separation);
    const sinH = Math.sin(state.altitude);
    const cosH = Math.cos(state.altitude);
    const along = forward * cosH - upward * sinH;
    const height = forward * sinH + upward * cosH;
    // At a few cells wide, individual ridges can jerk the reflection about.
    // Give the 1440 px ray-traced centroid more weight as the crescent thins.
    const reference = clamp((12 - side * fraction) / 10);
    return {
      roll,
      relativeAzimuth: Math.atan2(across, along),
      sunAltitude: Math.atan2(height, Math.hypot(across, along)),
      twilight: state.twilight,
      lightX: mix(flux ? mx / flux : 0, state.east * c - state.south * s, reference),
      lightY: mix(flux ? my / flux : 0, state.east * s + state.south * c, reference),
      strength: Math.sqrt(fraction / 0.71),
    };
  }
  return { pose, travel, draw, matchingFocal, horizonWindow };
}
