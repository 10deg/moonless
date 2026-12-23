// Rotate the same west-right, north-up camera as projectStars into Galactic
// coordinates. Hipparcos ICRS rotation, https://github.com/liberfa/erfa/blob/master/src/icrs2g.c
function galactic(x: number, y: number, z: number) {
  return {
    x: -0.05487556 * x - 0.87343709 * y - 0.48383502 * z,
    y: 0.49410943 * x - 0.44482963 * y + 0.74698224 * z,
    z: -0.86766615 * x - 0.19807637 * y + 0.45598378 * z,
  };
}

export function galacticView({ ra, dec }: { ra: number; dec: number }) {
  const c = Math.cos(ra),
    s = Math.sin(ra);
  const cd = Math.cos(dec),
    sd = Math.sin(dec);
  return {
    forward: galactic(c * cd, s * cd, sd),
    right: galactic(s, -c, 0),
    down: galactic(c * sd, s * sd, -cd),
  };
}

type View = ReturnType<typeof galacticView>;

// NASA SVS faint-star flux in Galactic plate carrée. The crop spans ±22.5°.
// Longitude increases leftward, with the Galactic centre in the middle.
const columns = 4096;
const rows = 512;
const unit = (2 * Math.PI) / columns;
const edge = Math.sin((rows / 2) * unit);
// Dim the entire band together without changing the distribution of faint stars.
const exposure = 0.6;
export type MilkyWayFrame = { view: View; width: number; height: number; focal: number };

export function milkyWayFrame(view: View, width: number, height: number, focal: number) {
  if (width <= 0 || height <= 0) return;
  const x = width / (2 * focal),
    y = height / (2 * focal);
  const nearest = Math.abs(view.forward.z) - x * Math.abs(view.right.z) - y * Math.abs(view.down.z);
  if (nearest > edge * Math.hypot(1, x, y)) return;
  const scale = Math.min(1, 1920 / Math.max(width, height));
  return {
    view,
    width: Math.max(1, Math.round(width * scale)),
    height: Math.max(1, Math.round(height * scale)),
    focal: focal * scale,
  };
}

// Invert the catalogue's tangent projection. Return fractional survey texels.
export function surveyPoint({ forward, right, down }: View, x: number, y: number) {
  const z = (forward.z + x * right.z + y * down.z) / Math.sqrt(1 + x * x + y * y);
  if (Math.abs(z) >= edge) return;
  const longitude = Math.atan2(
    forward.y + x * right.y + y * down.y,
    forward.x + x * right.x + y * down.x,
  );
  return { u: columns / 2 - longitude / unit - 0.5, v: rows / 2 - Math.asin(z) / unit - 0.5 };
}

function hash(x: number, y: number) {
  let h = Math.imul(x, 0x1f123bb5) ^ Math.imul(y, 0x5f356495);
  h = Math.imul(h ^ (h >>> 16), 0x7feb352d);
  h = Math.imul(h ^ (h >>> 15), 0x846ca68b);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

// Taper both components over the outer six degrees of the crop.
function fade(v: number) {
  const t = Math.min(1, Math.max(0, Math.min(v, rows - 1 - v) / 68));
  return t * t * (3 - 2 * t);
}

function diffuse(frame: MilkyWayFrame, survey: Uint8ClampedArray, pixels: Uint8ClampedArray) {
  const { width, height, focal, view } = frame;
  const stride = columns * 4;
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const sample = surveyPoint(
        view,
        (x + 0.5 - width / 2) / focal,
        (y + 0.5 - height / 2) / focal,
      );
      if (!sample) continue;
      const { u, v } = sample;
      const weight = fade(v);
      if (!weight) continue;
      const i = Math.floor(u),
        j = Math.floor(v);
      // build-milky-way encodes brightness independently of tint in green.
      const left = (i & (columns - 1)) * 4 + j * stride + 1;
      const right = ((i + 1) & (columns - 1)) * 4 + j * stride + 1;
      const fx = u - i,
        fy = v - j;
      const p = 4 * (y * width + x);
      const a = survey[left] * (1 - fx) + survey[right] * fx;
      const b = survey[left + stride] * (1 - fx) + survey[right + stride] * fx;
      const light = a * (1 - fy) + b * fy;
      const grain = hash(Math.floor(u * 8), Math.floor(v * 8));
      pixels[p] = pixels[p + 1] = pixels[p + 2] = 255;
      pixels[p + 3] = exposure * weight * light * (0.09 + 0.034 * grain);
    }
  }
}

// Resolve a fraction of the integrated light into subpixel stars. Sampling
// the survey grid keeps each point fixed on the sky even when the view moves.
function pinpoints(
  { width, height, focal, view }: MilkyWayFrame,
  survey: Uint8ClampedArray,
  pixels: Uint8ClampedArray,
) {
  const { forward, right, down } = view;
  // Intersect each latitude with a cone enclosing the viewport. Expand by
  // half a cell to include stars jittered toward the edge of the cone.
  const radius = Math.atan(Math.hypot(width, height) / (2 * focal));
  const minDepth = Math.cos(radius + unit / 2);
  const equatorial = Math.hypot(forward.x, forward.y);
  const middle = columns / 2 - Math.atan2(forward.y, forward.x) / unit;
  for (let j = 0; j < rows; j++) {
    const latitude = (rows / 2 - j - 0.5) * unit;
    const cosine = (minDepth - Math.sin(latitude) * forward.z) / (Math.cos(latitude) * equatorial);
    if (cosine >= 1) continue;
    const span = Math.acos(Math.max(-1, cosine)) / unit;
    const weight = fade(j);
    for (let column = Math.floor(middle - span); column < middle + span; column++) {
      const i = column & (columns - 1);
      const light = survey[4 * (j * columns + i) + 1];
      if (hash(i, j) >= (light * weight) / 460) continue;
      const l = (columns / 2 - i - hash(i + 914, j)) * unit;
      const b = (rows / 2 - j - hash(i, j + 185)) * unit;
      const x = Math.cos(l) * Math.cos(b),
        y = Math.sin(l) * Math.cos(b),
        z = Math.sin(b);
      const depth = x * forward.x + y * forward.y + z * forward.z;
      if (depth <= 0) continue;
      const u = width / 2 - 0.5 + ((x * right.x + y * right.y + z * right.z) * focal) / depth;
      const v = height / 2 - 0.5 + ((x * down.x + y * down.y + z * down.z) * focal) / depth;
      if (u < 0 || u >= width - 1 || v < 0 || v >= height - 1) continue;
      const fx = u - Math.floor(u),
        fy = v - Math.floor(v);
      const p = 4 * (Math.floor(v) * width + Math.floor(u)) + 3;
      const flux = exposure * (4 + 44 * hash(i + 62, j + 810) ** 5);
      pixels[p] += flux * (1 - fx) * (1 - fy);
      pixels[p + 4] += flux * fx * (1 - fy);
      pixels[p + width * 4] += flux * (1 - fx) * fy;
      pixels[p + width * 4 + 4] += flux * fx * fy;
    }
  }
}

export function renderMilkyWay(frame: MilkyWayFrame, survey: Uint8ClampedArray) {
  if (survey.length !== columns * rows * 4) throw new Error('Unexpected Gaia survey dimensions');
  const pixels = new Uint8ClampedArray(frame.width * frame.height * 4);
  diffuse(frame, survey, pixels);
  pinpoints(frame, survey, pixels);
  return pixels;
}
