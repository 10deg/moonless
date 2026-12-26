const rad = Math.PI / 180;

// Meeus, Astronomical Algorithms, ch. 48. Use days since J2000.0 so the
// site-wide icon works independently of the calendar's forecast year.
export function moonPhase(now: number) {
  const days = (now - Date.UTC(2000, 0, 1, 12)) / 86_400_000;
  const elongation = (297.8501921 + 12.19074911 * days) * rad;
  const sunAnomaly = (357.52911 + 0.985600281 * days) * rad;
  const moonAnomaly = (134.9633964 + 13.06499295 * days) * rad;
  const correction =
    6.289 * Math.sin(moonAnomaly) -
    2.1 * Math.sin(sunAnomaly) +
    1.274 * Math.sin(2 * elongation - moonAnomaly) +
    0.658 * Math.sin(2 * elongation) +
    0.214 * Math.sin(2 * moonAnomaly) +
    0.11 * Math.sin(elongation);
  const angle = Math.PI - elongation - correction * rad;
  return { illum: 50 * (1 + Math.cos(angle)), waning: Math.sin(angle) < 0 };
}

// In a 22 × 22 viewBox the terminator projects to a half-ellipse, or a straight
// line at quarter phase. Mirror both arcs for a waning Moon.
export function phasePath(illum: number, waning: boolean) {
  const outer = waning ? 0 : 1;
  const radius = 9 * (1 - illum / 50);
  const inner = radius > 0 ? 1 - outer : outer;
  const arc = radius === 0 ? 'L11 2' : `A${Math.abs(radius)} 9 0 0 ${inner} 11 2`;
  return `M11 2A9 9 0 0 ${outer} 11 20${arc}Z`;
}
