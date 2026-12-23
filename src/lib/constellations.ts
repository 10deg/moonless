const radians = Math.PI / 180;

// Roman (1987), VI/42. Preserve north-to-south order: the first match wins.
export function readBoundaries(data: string, names: { code: string }[]) {
  const ids = new Map(names.map(({ code }, id) => [code, id]));
  return data
    .trim()
    .split('\n')
    .map((line) => {
      const [start, end, south, code] = line.trim().split(/\s+/);
      const id = ids.get(code);
      if (id === undefined) throw new Error('Unknown constellation ' + code);
      return { start: Number(start), end: Number(end), south: Number(south), id };
    });
}

type Boundaries = ReturnType<typeof readBoundaries>;
type Arc = { ra1: number; dec1: number; ra2: number; dec2: number };

// Sweep north from Octans. Each Roman row replaces part of the band below it.
// Only borders between distinct owners are real edges, including across 0h.
export function boundaryArcs(rows: Boundaries) {
  const hours = [...new Set(rows.flatMap((r) => [r.start, r.end]))].sort((a, b) => a - b);
  const degrees = [...new Set(rows.map((r) => r.south))].reverse();
  const current = new Uint8Array(hours.length - 1);
  let index = rows.length - 1;
  const bands = degrees.map((south) => {
    while (index >= 0 && rows[index].south === south) {
      const { start, end, id } = rows[index--];
      current.fill(id, hours.indexOf(start), hours.indexOf(end));
    }
    return current.slice();
  });
  degrees.push(90);
  const outlines = new Map<number, Arc[]>();
  function edge(a: number, b: number, ra1: number, dec1: number, ra2: number, dec2: number) {
    if (a === b) return;
    for (const id of [a, b]) {
      const arcs = outlines.get(id) ?? [];
      const last = arcs.at(-1);
      // Merge straight runs so the dot pattern continues across catalogue cuts.
      if (
        last &&
        last.ra2 === ra1 &&
        last.dec2 === dec1 &&
        (last.ra1 === ra2 || last.dec1 === dec2)
      ) {
        last.ra2 = ra2;
        last.dec2 = dec2;
      } else {
        arcs.push({ ra1, dec1, ra2, dec2 });
        outlines.set(id, arcs);
      }
    }
  }
  for (let j = 1; j < bands.length; j++) {
    for (let i = 0; i < current.length; i++) {
      edge(bands[j - 1][i], bands[j][i], hours[i], degrees[j], hours[i + 1], degrees[j]);
    }
  }
  for (let i = 0; i < current.length; i++) {
    for (let j = 0; j < bands.length; j++) {
      edge(bands[j].at(i - 1)!, bands[j][i], hours[i], degrees[j], hours[i], degrees[j + 1]);
    }
  }
  return outlines;
}

type Vector = [number, number, number];

// Rotate ICRS camera axes into the mean equator and equinox of B1875.
// Fixed rotation from PyERFA: erfa.pmat06(*erfa.epb2jd(1875.0)).
function b1875(x: number, y: number, z: number): Vector {
  return [
    0.99953592804 * x + 0.027935235948 * y + 0.012147063454 * z,
    -0.027935234881 * x + 0.999609720752 * y - 0.000169792795 * z,
    -0.012147065909 * x - 0.000169617072 * y + 0.999926207287 * z,
  ];
}

// Use the same axes for both directions, in focal lengths from the screen centre.
export function boundaryView({ ra, dec }: { ra: number; dec: number }) {
  const c = Math.cos(ra),
    s = Math.sin(ra);
  const cd = Math.cos(dec),
    sd = Math.sin(dec);
  return {
    forward: b1875(c * cd, s * cd, sd),
    right: b1875(s, -c, 0),
    down: b1875(c * sd, s * sd, -cd),
  };
}
type View = ReturnType<typeof boundaryView>;

export function constellationAt(
  rows: Boundaries,
  { forward, right, down }: View,
  x: number,
  y: number,
) {
  const u = forward[0] + x * right[0] + y * down[0];
  const v = forward[1] + x * right[1] + y * down[1];
  const w = forward[2] + x * right[2] + y * down[2];
  const hours = ((Math.atan2(v, u) * 12) / Math.PI + 24) % 24;
  const degrees = Math.atan2(w, Math.hypot(u, v)) / radians;
  for (const { start, end, south, id } of rows) {
    if (degrees >= south && hours >= start && hours < end) return id;
  }
}

export function projectOutline(arcs: Arc[], view: View) {
  const paths: { x: number; y: number }[][] = [];
  for (const { ra1, dec1, ra2, dec2 } of arcs) {
    // Subdivide parallels to preserve their curvature in the tangent plane.
    const steps = Math.ceil(Math.max((ra2 - ra1) * 15, dec2 - dec1) / 0.5);
    let path: { x: number; y: number }[] = [];
    for (let i = 0; i <= steps; i++) {
      const ra = (ra1 + ((ra2 - ra1) * i) / steps) * 15 * radians;
      const dec = (dec1 + ((dec2 - dec1) * i) / steps) * radians;
      const u = Math.cos(ra) * Math.cos(dec),
        v = Math.sin(ra) * Math.cos(dec),
        w = Math.sin(dec);
      const dot = (axis: Vector) => axis[0] * u + axis[1] * v + axis[2] * w;
      const depth = dot(view.forward);
      // The farthest viewport corner is under 51 degrees from the centre.
      if (depth < 0.5) {
        path = [];
        continue;
      }
      if (!path.length) paths.push(path);
      path.push({ x: dot(view.right) / depth, y: dot(view.down) / depth });
    }
  }
  return paths;
}
