const radians = Math.PI / 180;

// Sample equal areas of the sphere, including the poles.
export function randomDirection() {
  return { ra: Math.random() * 2 * Math.PI, dec: Math.asin(2 * Math.random() - 1) };
}

// Project once onto a plane tangent to the chosen direction, north up and east
// left as seen from inside the celestial sphere. Coordinates are in focal lengths.
export function projectStars(data: DataView, center: { ra: number; dec: number }) {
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
    const magnitude = data.getInt16(offset + 4, true) / 100;
    const tint = data.getUint8(offset + 6);
    // Compress flux relative to a sixth-magnitude star for the display.
    const flux = 10 ** (0.4 * (6 - magnitude));
    const bright = magnitude <= 3;
    stars.push({
      index: offset / 7,
      x,
      y,
      magnitude,
      tint,
      bright,
      size: bright ? 35 * 10 ** (0.06 * (3 - magnitude)) : 6.5 * flux ** 0.25,
      // Keep the original curve through V=6 and fade the new faint tail gently.
      brightness: flux < 1 ? 0.23 * flux ** 0.65 : 0.23 + 0.74 * (1 - flux ** -0.35),
      phase: Math.random() * Math.PI * 2,
      frequency: 0.7 + Math.random() * 1.7,
    });
  }
  return stars;
}

// A 68° horizontal field at 1440px. Keep the same angular scale on smaller
// screens and limit the long edge to 80° to avoid stretching wide-screen corners.
export function frameStars(
  stars: ReturnType<typeof projectStars>,
  width: number,
  height: number,
  limit: number,
  connections?: DataView,
) {
  const focal = Math.max(
    720 / Math.tan(34 * radians),
    Math.max(width, height) / (2 * Math.tan(40 * radians)),
  );
  const visible = [];
  type Point = { x: number; y: number };
  const vertices = new Map<number, Point>();
  for (const star of stars) {
    if (star.magnitude > limit) continue;
    const x = star.x * focal + width / 2;
    const y = star.y * focal + height / 2;
    // Keep offscreen endpoints so lines continue to the edge of the canvas.
    if (connections) vertices.set(star.index, { x, y });
    const edge = star.size / 2;
    if (x < -edge || x > width + edge || y < -edge || y > height + edge) continue;
    visible.push({ ...star, x, y });
  }
  const segments: [Point, Point][] = [];
  if (connections) {
    for (let i = 0; i < connections.byteLength; i += 4) {
      const a = vertices.get(connections.getUint16(i, true));
      const b = vertices.get(connections.getUint16(i + 2, true));
      if (!a || !b) continue;
      if (Math.max(a.x, b.x) < 0 || Math.min(a.x, b.x) > width) continue;
      if (Math.max(a.y, b.y) < 0 || Math.min(a.y, b.y) > height) continue;
      segments.push([a, b]);
    }
  }
  return { visible, segments };
}
