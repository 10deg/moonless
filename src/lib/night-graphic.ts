import {
  clockTime,
  rad,
  type Catalogue,
  type Night,
  type Shot,
  type SkySample,
} from './lunar-night.ts';
import { phasePath } from './moon-phase.ts';
import { mapURL, shotPoints } from './lunar-places.ts';

// Orthographic projection with lunar north up. Break coastlines at the limb.
export function lunarProjection(rings: Catalogue['maria'], lon0: number, lat0: number) {
  const cos = Math.cos(lat0 * rad),
    sin = Math.sin(lat0 * rad);
  function project(lon: number, lat: number) {
    const delta = (lon - lon0) * rad;
    const equator = Math.cos(lat * rad),
      pole = Math.sin(lat * rad);
    const meridian = equator * Math.cos(delta);
    return {
      x: equator * Math.sin(delta),
      y: meridian * sin - pole * cos,
      visible: meridian * cos + pole * sin > 0,
    };
  }
  const maria = rings
    .map((ring) => {
      let curve = '',
        previous = false,
        closed = true;
      for (const [lon, lat] of ring) {
        const p = project(lon, lat);
        if (p.visible)
          curve +=
            (previous ? 'L' : 'M') + (11 + 9 * p.x).toFixed(2) + ' ' + (11 + 9 * p.y).toFixed(2);
        else closed = false;
        previous = p.visible;
      }
      return curve ? `<path d="${curve}" fill="${closed ? '#455b74' : 'none'}"/>` : '';
    })
    .join('');
  return { project, maria };
}

function locator(catalogue: Catalogue, sample: SkySample, shot?: Shot) {
  const [, , , , illumination, lon0, lat0, sunLon, sunLat] = sample;
  const { project, maria } = lunarProjection(catalogue.maria, lon0, lat0);
  const sun = project(sunLon, sunLat);
  const rotate = Math.atan2(sun.y, sun.x) / rad;
  const points = (shot ? shotPoints(shot) : []).map((p) => ({ ...p, ...project(p.lon, p.lat) }));
  const visible = points.filter((p) => p.visible);
  const main = visible[0] ?? points[0];
  const link = (point?: typeof main) => {
    const title = point
      ? '在 LunarMap 中查看 ' + point.name.replaceAll('&', '&amp;').replaceAll('"', '&quot;')
      : '打开 LunarMap';
    return `href="${point?.url ?? mapURL}" target="_blank" rel="noopener noreferrer" aria-label="${title}"`;
  };
  const pins = visible
    .map(
      ({ x, y }) =>
        `<circle cx="${11 + 9 * x}" cy="${11 + 9 * y}" r=".58" fill="#fc9057" stroke="#291d1b" stroke-width=".2"/>`,
    )
    .join('');
  // The whole disc links to the primary marker. Compound events also have
  // independent links over their other pins, without nesting anchors.
  const extra = visible
    .slice(1)
    .map(
      (p) =>
        `<a class="locator-pin" ${link(p)} style="left:${50 + 45 * p.x}%;top:${50 + 45 * p.y}%"></a>`,
    )
    .join('');
  return `<div class="locator-map"><a class="locator-link" ${link(main)}>
    <svg class="lunar-locator" viewBox="1 1 20 20" role="img" aria-label="月面位置，月球北极朝上，月面东侧在右">
    <circle cx="11" cy="11" r="9" fill="#202c42" stroke="#869aba" stroke-width=".1"/>
    <path d="${phasePath(illumination, false)}" fill="#e9dfc9" transform="rotate(${rotate} 11 11)"/>
    <g stroke="#8292a3" stroke-width=".07" fill-opacity=".29" stroke-opacity=".6">${maria}</g>
    ${pins}</svg></a>${extra}</div>`;
}

// The time axis runs continuously through midnight. Text and the selected
// point are HTML overlays so that the graph can resize without stretching them.
function altitudeCurve(night: Night, step: number, minimum: number, shot?: Shot) {
  const { first, sky } = night;
  const last = sky.length - 1;
  const x = (i: number) => (i * 100) / last;
  const y = (alt: number) => 100 - (alt * 100) / 90;
  const curve = sky.map(([alt], i) => `${x(i).toFixed(2)},${y(alt).toFixed(2)}`).join(' ');
  let grid = '',
    labels = '';
  for (let h = 18; h <= 30; h += 2) {
    const left = x((h * 60 - first) / step);
    if (left < 0 || left > 100) continue;
    grid += `<path d="M${left} 0v100" class="${h === 24 ? 'midnight' : ''}"/>`;
    labels += `<span style="left:${left}%">${h === 24 ? '<b class="wide-name">次日 </b>' : ''}${String(h % 24).padStart(2, '0')}</span>`;
  }
  const band = shot
    ? `<rect x="${x(shot.first)}" width="${x(shot.last - shot.first)}" height="100" fill="var(--moon)" opacity=".09"/>`
    : '';
  const dot = shot
    ? `<i class="best-dot" style="left:${x(shot.best)}%;top:${y(sky[shot.best][0])}%"></i>`
    : '';
  const high = Math.max(...sky.map((s) => s[0]));
  const peak = sky.findIndex((s) => s[0] === high);
  return `<div class="track">
    <div><small>月球高度角</small>${shot ? '<small class="track-key">拍摄时段　● 最佳拍摄时刻</small>' : ''}<small>夜间最高 ${high.toFixed(1)}°　${clockTime(first + peak * step)}</small></div>
    <div class="curve" role="img" aria-label="月球高度角曲线，虚线为最低高度角 ${minimum} 度${shot ? '，色带为拍摄时段' : ''}">
      <svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
        <defs><linearGradient id="moon-height" x2="0" y2="1">
          <stop stop-color="var(--color-accent)" stop-opacity=".24"/>
          <stop offset="1" stop-color="var(--color-accent)" stop-opacity=".015"/>
        </linearGradient></defs>
        ${band}
        <g stroke="var(--color-line)"><path d="M0 0H100M0 50H100M0 100H100"/>${grid}</g>
        <polygon points="0,100 ${curve} 100,100" fill="url(#moon-height)"/>
        <path d="M0 ${y(minimum)}H100" stroke="var(--color-muted)" opacity=".72" stroke-dasharray="3 5"/>
        <polyline fill="none" stroke="var(--color-accent)" stroke-width="1.7" points="${curve}"/>
      </svg>
      <span class="scale">90°</span><span class="scale">45°</span><span class="scale">0°</span>
      ${labels}${dot}${high <= 0 ? '<span class="below">整夜在地平线下</span>' : ''}
    </div>
  </div>`;
}

type Readout = { name: string; shot?: Shot };

export function nightGraphic(
  night: Night,
  catalogue: Catalogue,
  minimum: number,
  name: string,
  shot?: Shot,
  alternatives: Readout[] = [],
) {
  const middle = Math.floor(night.sky.length / 2);
  // Only the small text blocks share a grid cell. The map and curve are
  // rendered once, for the active target.
  function readout({ name, shot }: Readout, index: number) {
    const i = shot?.best ?? middle;
    const sample = night.sky[i];
    const time = clockTime(night.first + i * catalogue.step);
    const diameter = (21600 / Math.PI) * Math.atan(catalogue.radius / sample[3]);
    return `<div class="selected-shot"${index ? ' aria-hidden="true"' : ''}>
      <span>${shot ? name : '夜间月相'}</span>
      <strong>${time}</strong>
      <small>${shot ? '最佳拍摄时刻' : '夜间中点'}　高度角 ${sample[0].toFixed(1)}°</small>
      <small>照明率 ${sample[4].toFixed(1)}%　视直径 ${diameter.toFixed(1)}′</small>
    </div>`;
  }
  return `${locator(catalogue, night.sky[shot?.best ?? middle], shot)}
  ${[{ name, shot }, ...alternatives].map(readout).join('')}
  ${altitudeCurve(night, catalogue.step, minimum, shot)}`;
}
