// PixelMoon's pixel-art contour pass for the Poems disc. See CREDITS.txt.
const clamp = (v) => Math.min(1, Math.max(0, v));

// Work in an octant. Changes at a tangent or at a 45° shoulder must
// be reflected at all eight positions to leave the centre unchanged.
function outline(n) {
  const r = n / 2,
    left = new Int16Array(Math.ceil(r));
  for (let y = 0; y < r; y++) left[y] = Math.ceil(r - Math.sqrt(r * r - (r - y - 0.5) ** 2) - 0.5);
  if (n >= 14) {
    // Shorten the ends of a flat cap, never carve a notch in the middle.
    const trim = (y) => {
      const x = left[y];
      if (x <= y || left[x] !== y || (y && left[y - 1] <= x + 1)) return false;
      if (Math.hypot(r - y - 0.5, r - x - 0.5) < r - 0.68) return false;
      left[y]++;
      left[x]++;
      return true;
    };
    while (n - 2 * left[0] > Math.sqrt(n) + 0.8) {
      if (!trim(0)) break;
    }
    // A run of identical -1 steps is a straight bevel. Move its two
    // shoulders in by one, then rebalance the step immediately above it.
    for (let y = 1; y < r; y++) {
      let end = y;
      while (end + 1 < left.length && left[end + 1] === left[end] - 1) end++;
      if (end - y >= 4 && trim(y)) {
        if (end - y >= 7) trim(y + 1);
        if (y > 1 && left[y - 2] - left[y - 1] > left[y - 1] - left[y] + 1) trim(y - 1);
      }
      y = end;
    }
  }
  const mask = new Uint8Array(n * n);
  for (let y = 0; y < n; y++) {
    const inset = left[Math.min(y, n - 1 - y)];
    mask.fill(1, y * n + inset, (y + 1) * n - inset);
  }
  return mask;
}

// Inspect a five-cell boundary strip in both directions. A candidate must
// meet a turn at one end and have opposite material across the entire strip.
// Read from an immutable pass, so scan order never propagates the changes.
function arrange(q, mask, n, strength, result) {
  result.set(q);
  const directions = [1, n, n + 1, n - 1];
  for (let i = 0; i < q.length; i++) {
    const a = q[i];
    if (a <= 0.15 || a >= 0.85) continue;
    let positive = 0,
      negative = 0;
    for (const step of directions)
      for (let sign = -1; sign <= 1; sign += 2) {
        const d = step * sign,
          p = i - d,
          end = i + 4 * d;
        if (!mask[p] || !mask[end] || Math.abs((p % n) - (end % n)) > 5) continue;
        const normal = step === 1 ? n : step === n ? 1 : step === n + 1 ? n - 1 : n + 1;
        if (
          !mask[i + normal] ||
          !mask[i - normal] ||
          Math.abs(((i + normal) % n) - ((i - normal) % n)) > 2
        )
          continue;
        const inward = q[i + normal] > q[i - normal] ? normal : -normal;
        const turn = q[p] - q[i + d],
          side = Math.sign(turn);
        if (Math.abs(turn) < 0.06) continue;
        let support = side * (q[p] - 0.5);
        for (let j = i + d; j !== end + d && support > 0; j += d) {
          const other = j + side * inward;
          if (!mask[j] || !mask[other] || Math.abs((j % n) - (other % n)) > 1) {
            support = 0;
            break;
          }
          support = Math.min(support, side * (0.5 - q[j]), side * (q[other] - 0.5));
        }
        const amount = clamp(support * 6) * clamp((Math.abs(turn) - 0.06) * 3.5);
        if (side > 0) positive = Math.max(positive, amount);
        else negative = Math.max(negative, amount);
      }
    // Two equally strong turns on a straight slope cancel, in any orientation.
    result[i] = clamp(
      a + strength * (positive - negative) * 0.24 * clamp(1 - Math.abs(a - 0.5) / 0.35),
    );
  }
  return result;
}

function contourGrid(n, cells) {
  const mask = outline(n),
    q = new Float32Array(n * n);
  const adjusted = new Float32Array(n * n);
  const steps = 3;
  const minDepth = 1 / Math.sqrt(n * steps);
  const elbows = [];
  for (const cell of cells) {
    const i = cell.index;
    cell.rim =
      !mask[i - 1] ||
      !mask[i + 1] ||
      !mask[i - n] ||
      !mask[i + n] ||
      i % n === 0 ||
      i % n === n - 1;
  }
  // Locate inner corners of diagonal pairs once. At a one-cell
  // crescent, these are the only safe sites for a connecting half-tone.
  for (const { index: i, rim } of cells) {
    if (rim || !mask[i]) continue;
    for (const h of [-1, 1])
      for (const v of [-n, n]) {
        if (!mask[i + h + v]) elbows.push([i, i + h, i + v]);
      }
  }
  return function coverage(dx, dy, dz) {
    for (const { index: i, x, y, z, rim } of cells) {
      if (!mask[i]) {
        q[i] = -1;
        continue;
      }
      const h = dx * x + dy * y + dz * z;
      let a = h > 0 ? 1 : 0;
      // Spend subpixel samples only along the limb and the terminator.
      if (rim || Math.abs(h) < (1.6 + (2 * Math.abs(dz)) / z) / n) {
        let lit = 0,
          total = 0;
        for (let j = 0; j < steps; j++)
          for (let k = 0; k < steps; k++) {
            const u = x + (((k + 0.5) * 2) / steps - 1) / n,
              v = y + (((j + 0.5) * 2) / steps - 1) / n;
            const d = 1 - u * u - v * v;
            if (d <= 0) continue;
            const w = Math.sqrt(d);
            lit += clamp(
              0.5 +
                ((dx * u + dy * v + dz * w) * n * steps * 0.5) /
                  (1 + Math.abs(dz) * (1 / Math.max(w, minDepth) - 1)),
            );
            total++;
          }
        a = lit / total;
        // Account for a sub-cell crescent at a rounded-in rim. Its radial
        // thickness tends continuously to zero at conjunction.
        if (rim && dz < 0) {
          const along = Math.max(0, dx * x + dy * y) / Math.hypot(x, y);
          const width = n * 0.5 * (1 + dz / Math.hypot(dz, along));
          // Near a hairline the exact centre may lie in shadow. Keep
          // the endpoints dim, and give the last thin arc a little contrast.
          const band = clamp(width);
          const weight = clamp(-dz * 2);
          a += weight * (band ** 0.7 - a);
        }
      }
      q[i] = dz <= -1 + 1e-12 ? 0 : dz >= 1 - 1e-12 ? 1 : a;
    }
    // A quarter Moon really does have a straight terminator.
    const result = arrange(q, mask, n, clamp(Math.abs(dz) * 5), adjusted);
    const gain = clamp(-dz * 2) * 0.4;
    if (gain)
      for (const [i, a, b] of elbows) {
        result[i] = Math.max(result[i], gain * Math.min(q[a], q[b]));
      }
    return result;
  };
}
