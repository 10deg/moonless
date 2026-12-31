const radians = Math.PI / 180;
type Direction = { ra: number; dec: number };
export type SkyCamera = { focal: number };
// The narrow field can resolve Hipparcos stars down to V=10 at full density.
export const narrowGain = 3.5;

function appearance(magnitude: number, bright: boolean) {
  const flux = 10 ** (0.4 * (6 - magnitude));
  return {
    size: bright ? 35 * 10 ** (0.06 * (3 - magnitude)) : 6.5 * flux ** 0.25,
    brightness: flux < 1 ? 0.23 * flux ** 0.65 : 0.23 + 0.74 * (1 - flux ** -0.35),
  };
}

// Sample equal areas of the sphere, including the poles.
export function randomDirection() {
  return { ra: Math.random() * 2 * Math.PI, dec: Math.asin(2 * Math.random() - 1) };
}

// Project once onto a plane tangent to the chosen direction, north up and east
// left as seen from inside the celestial sphere. Coordinates are in focal lengths.
export function projectStars(data: DataView, center: Direction, extent = Infinity) {
  const sinCenter = Math.sin(center.dec);
  const cosCenter = Math.cos(center.dec);
  const stars = [];
  for (let offset = 0; offset < data.byteLength; offset += 7) {
    // Packed by scripts/build-stars.mjs, little-endian.
    const ra = (data.getUint16(offset, true) / 65536) * 2 * Math.PI;
    const dec = (data.getInt16(offset + 2, true) / 32767) * (Math.PI / 2);
    const delta = ra - center.ra;
    const sinDec = Math.sin(dec);
    const cosDec = Math.cos(dec);
    const along = cosDec * Math.cos(delta);
    const forward = along * cosCenter + sinDec * sinCenter;
    if (forward <= 0) continue;

    const x = (-cosDec * Math.sin(delta)) / forward;
    const y = (along * sinCenter - sinDec * cosCenter) / forward;
    if (Math.max(Math.abs(x), Math.abs(y)) > extent) continue;
    const magnitude = data.getInt16(offset + 4, true) / 100;
    const tint = data.getUint8(offset + 6);
    const bright = magnitude <= 3;
    stars.push({
      index: offset / 7,
      x,
      y,
      magnitude,
      tint,
      bright,
      ...appearance(magnitude, bright),
      phase: Math.random() * Math.PI * 2,
      frequency: 0.7 + Math.random() * 1.7,
    });
  }
  return stars;
}

type Point = { x: number; y: number };
export type Edge = { a: Point; b: Point };
type Segment = Edge & { constellation: number };

// Keep the linear phase so a pointer reversing course resumes at the same brightness.
export function hoverFade(phase: number, hovered: boolean, seconds: number) {
  const next = hovered ? Math.min(1, phase + seconds / 0.28) : Math.max(0, phase - seconds / 0.55);
  return { phase: next, light: next * next * (3 - 2 * next) };
}

// Test the full padded text rectangle against a line segment. The separating
// axes are the two screen axes and the normal to the segment.
function overlaps(edges: Edge[], cx: number, cy: number, halfWidth: number, halfHeight: number) {
  for (const { a, b } of edges) {
    if (
      Math.max(a.x, b.x) < cx - halfWidth ||
      Math.min(a.x, b.x) > cx + halfWidth ||
      Math.max(a.y, b.y) < cy - halfHeight ||
      Math.min(a.y, b.y) > cy + halfHeight
    )
      continue;
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const distance = Math.abs(dx * (cy - a.y) - dy * (cx - a.x));
    if (distance <= Math.abs(dx) * halfHeight + Math.abs(dy) * halfWidth) return true;
  }
  return false;
}

// Choose once on entry. Search farther into the region if the usual positions
// meet an edge. For a narrow sliver, prefer clear sky just outside the figure.
export function labelPosition(
  segments: Edge[],
  x: number,
  y: number,
  width: number,
  height: number,
  right: number,
  bottom: number,
  inside: (x: number, y: number) => boolean = () => true,
  boundary: Edge[] = [],
): Point {
  const gap = 18;
  const margin = 10;
  const hw = width / 2;
  const hh = height / 2;
  const clamp = (value: number, limit: number) => Math.max(margin, Math.min(value, limit - margin));
  let best = { x: clamp(x + gap, right - width), y: clamp(y + gap, bottom - height) };
  let bestScore = Infinity;
  function consider(cx: number, cy: number) {
    if (
      cx - hw < margin ||
      cy - hh < margin ||
      cx + hw > right - margin ||
      cy + hh > bottom - margin
    )
      return false;
    if (Math.abs(cx - x) < hw + 10 && Math.abs(cy - y) < hh + 10) return false;
    if (overlaps(boundary, cx, cy, hw + 8, hh + 8)) return false;
    const clear = !overlaps(segments, cx, cy, hw + 6, hh + 6);
    const within = inside(cx, cy);
    const score = Math.hypot(cx - x, cy - y) + (within ? 0 : 160) + (clear ? 0 : 480);
    if (score < bestScore) {
      best = { x: cx - hw, y: cy - hh };
      bestScore = score;
    }
    return within && clear;
  }
  for (const cx of [x + hw + gap, x - hw - gap, x]) {
    for (const cy of [y - hh - gap, y + hh + gap, y]) {
      if (consider(cx, cy)) return best;
    }
  }
  // Only search the neighbourhood on a crowded entry, never on animation frames.
  const reach = 336;
  for (let dx = -reach; dx <= reach; dx += 12) {
    for (let dy = -reach; dy <= reach; dy += 12) {
      if (dx * dx + dy * dy < bestScore * bestScore) consider(x + dx, y + dy);
    }
  }
  return best;
}

// A 68° horizontal field at 1440px. Keep the same angular scale on smaller
// screens and limit the long edge to 80° to avoid stretching wide-screen corners.
export function skyFocalLength(width: number, height: number) {
  return Math.max(
    720 / Math.tan(34 * radians),
    Math.max(width, height) / (2 * Math.tan(40 * radians)),
  );
}

export function frameStars(
  stars: ReturnType<typeof projectStars>,
  width: number,
  height: number,
  limit: number,
  connections?: DataView,
  spikeScale = 1,
  pointScale = 1,
  camera?: SkyCamera,
) {
  const focal = camera?.focal ?? skyFocalLength(width, height);
  const gain = camera ? narrowGain : 0;
  const visible = [];
  const vertices = new Map<number, Point>();
  for (const star of stars) {
    if (star.magnitude > limit + gain) continue;
    const x = star.x * focal + width / 2;
    const y = star.y * focal + height / 2;
    // Keep offscreen endpoints so lines continue to the edge of the canvas.
    if (connections) vertices.set(star.index, { x, y });
    // Discard distant points before applying the exposure change. Star images
    // stay point-like while their angular separation follows the new camera.
    if (x < -128 || x > width + 128 || y < -128 || y > height + 128) continue;
    const { size, brightness } = gain ? appearance(star.magnitude - gain, star.bright) : star;
    const edge = (size / 2) * (star.bright ? Math.max(pointScale, spikeScale) : pointScale);
    if (x < -edge || x > width + edge || y < -edge || y > height + edge) continue;
    const fade = star.magnitude <= limit ? 1 : Math.min(1, (limit + gain - star.magnitude) / 0.4);
    visible.push({ ...star, x, y, size, brightness: brightness * fade });
  }
  const segments: Segment[] = [];
  if (connections) {
    for (let i = 0; i < connections.byteLength; i += 5) {
      const a = vertices.get(connections.getUint16(i, true));
      const b = vertices.get(connections.getUint16(i + 2, true));
      if (!a || !b) continue;
      if (Math.max(a.x, b.x) < 0 || Math.min(a.x, b.x) > width) continue;
      if (Math.max(a.y, b.y) < 0 || Math.min(a.y, b.y) > height) continue;
      segments.push({ a, b, constellation: connections.getUint8(i + 4) });
    }
  }
  return { visible, segments, focal };
}
