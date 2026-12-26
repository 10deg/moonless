import type { Forecast } from './moon-calendar';
import { clairObscur } from './moon-labels.ts';

export type SkySample = [
  altitude: number,
  azimuth: number,
  sunAltitude: number,
  distance: number,
  illumination: number,
  observerLon: number,
  observerLat: number,
  sunLon: number,
  sunLat: number,
];
export type Night = { first: number; sky: SkySample[] };
type Point = [lon: number, lat: number];
type Feature = {
  name: string;
  zh: string;
  kind: string;
  lon: number;
  lat: number;
  km: number;
  iau: string | null;
};
type Relief = Feature & { low: number; high: number; priority: boolean };
type Limb = Feature & { radius: number };
export type Catalogue = {
  step: number;
  radius: number;
  relief: Relief[];
  limb: Limb[];
  anchors: Record<string, Point[]>;
  maria: Point[][];
};
type Target =
  | { kind: 'relief'; feature: Relief }
  | { kind: 'limb'; feature: Limb }
  | { kind: 'light'; event: Forecast };
export type Shot = Target & {
  first: number;
  best: number;
  last: number;
  solar: number;
  margin: number;
  rising: boolean;
  score: number;
};

export const rad = Math.PI / 180;
type Vector = [number, number, number];
export function direction(lon: number, lat: number): Vector {
  const r = Math.cos(lat * rad);
  return [r * Math.cos(lon * rad), r * Math.sin(lon * rad), Math.sin(lat * rad)];
}
const dot = (a: Vector, b: Vector) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const angle = (sine: number) => Math.asin(Math.max(-1, Math.min(1, sine))) / rad;
const sin = (a: number) => Math.sin(a * rad);

export const isSurfaceEvent = (row: Forecast) =>
  row.cat === '极端天平动' || row.cat === clairObscur;

// December 31's track runs into January 1. Windows already underway before
// midnight are present in both annual catalogues, so only add new starts.
export function newYearMorning(year: string, rows: Forecast[]) {
  const day = `${Number(year) + 1}-01-01`;
  return rows.filter((row) => row.cat === clairObscur && row.s >= day && row.s < day + ' 08:00:00');
}

export function clockTime(minute: number) {
  const pair = (n: number) => String(n).padStart(2, '0');
  return (
    (minute >= 1440 ? '次日 ' : '') + pair(Math.floor(minute / 60) % 24) + ':' + pair(minute % 60)
  );
}

export function planNight(
  day: string,
  night: Night,
  catalogue: Catalogue,
  events: Forecast[],
  minAltitude: number,
): Shot[] {
  const shots: Shot[] = [];
  const { first, sky } = night;
  const { step, radius } = catalogue;
  const midnight = Date.parse(day + 'T00:00:00+08:00');
  const times = sky.map((_, i) => midnight + (first + i * step) * 60_000);
  const sun = sky.map((s) => direction(s[7], s[8]));
  const eye = sky.map((s) => direction(s[5], s[6]));
  const usable = sky.map((s, i) => (s[0] >= minAltitude ? i : -1)).filter((i) => i >= 0);
  if (!usable.length) return shots;

  // Keep contiguous windows separate. A constraint can turn false and then true
  // again, particularly at the limb. All stored indices refer to the evening's grid.
  function scan(target: Target, normals: Vector[], start = 0, peak = 0, end = Infinity) {
    const low = target.kind === 'relief' ? target.feature.low : 1;
    const high = target.kind === 'relief' ? target.feature.high : 30;
    const minSun = sin(low),
      maxSun = sin(high);
    const normal = normals[0];
    let row: Shot | undefined;
    for (const i of usable) {
      if (times[i] < start || times[i] > end) continue;
      const light = dot(normal, sun[i]);
      if (target.kind !== 'light' && (light < minSun || light > maxSun)) continue;
      if (target.kind === 'limb' && sky[i][4] > 98) continue;
      // Tsukikage's point_observing_windows uses the direction from the surface,
      // not the centre of the Moon. Check every anchor of a compound effect.
      const facing = dot(normal, eye[i]);
      const limit = radius / sky[i][3];
      if (facing <= limit || (normals.length > 1 && normals.some((n) => dot(n, eye[i]) <= limit)))
        continue;

      const solar = angle(light);
      const margin = angle(facing) + (target.kind === 'limb' ? target.feature.radius : 0);
      let score: number;
      if (target.kind === 'relief') {
        // Prefer high elevation and light near the middle of the feature's band.
        const offset = (2 * solar - high - low) / (high - low);
        score = sin(sky[i][0]) * (1 - 0.5 * offset ** 2);
      } else if (target.kind === 'limb') {
        score = margin;
      } else {
        score = -Math.abs(times[i] - peak);
      }
      if (!row || row.last + 1 !== i) {
        row = {
          ...target,
          first: i,
          best: i,
          last: i,
          solar,
          margin,
          score,
          rising:
            dot(normal, sun[Math.min(i + 1, sun.length - 1)]) >
            dot(normal, sun[Math.max(i - 1, 0)]),
        };
        shots.push(row);
      } else {
        row.last = i;
        if (score > row.score) Object.assign(row, { best: i, solar, margin, score });
      }
    }
  }

  for (const feature of catalogue.relief)
    scan({ kind: 'relief', feature }, [direction(feature.lon, feature.lat)]);
  for (const feature of catalogue.limb)
    scan({ kind: 'limb', feature }, [direction(feature.lon, feature.lat)]);
  const stamp = (s: string) => Date.parse(s.replace(' ', 'T') + '+08:00');
  for (const event of events) {
    if (event.cat !== clairObscur) continue;
    const start = stamp(event.s),
      end = stamp(event.e);
    if (start > times[times.length - 1] || end < times[0]) continue;
    const points = catalogue.anchors[event.title];
    scan(
      { kind: 'light', event },
      points.map(([lon, lat]) => direction(lon, lat)),
      start,
      stamp(event.t),
      end,
    );
  }
  return shots;
}
