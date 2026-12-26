import landmarkTiers from '../data/lunar-landmarks.json' with { type: 'json' };
import type { Forecast } from './moon-calendar';
import { clairObscur } from './moon-labels.ts';
import { clockTime, planNight, rad, type Catalogue, type Night, type Shot } from './lunar-night.ts';
import { locations, shotPoints } from './lunar-places.ts';
import { nightGraphic } from './night-graphic.ts';

// Match Tsukikage's CLASS_LABELS for the catalogue's feature types.
const families: Record<string, string> = {
  crater: '环形坑',
  mons: '山脉',
  rupes: '峭壁',
  vallis: '月谷',
  rima: '月溪',
  catena: '坑链',
  dorsum: '山脊',
  promontorium: '海角',
  dome: '穹丘',
  basin: '大型撞击盆地',
  pit: '坑洞',
  Crater: '环形坑',
  Sea: '月海',
  'Mountain range': '山脉',
};
const escapeText = (s: string) =>
  s.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;');
const label = (shot: Shot) =>
  shot.kind === 'light' ? shot.event.title : shot.feature.zh || shot.feature.name;
const deg = (angle: number) => angle.toFixed(1) + '°';
const latitude = (lat: number) => `${Math.abs(lat).toFixed(2)}°${lat < 0 ? 'S' : 'N'}`;
const longitude = (lon: number) => `${Math.abs(lon).toFixed(2)}°${lon < 0 ? 'W' : 'E'}`;
const colongitude = (lon: number) => (450 - lon) % 360;
const batch = 15;

function link(url: string, text: string) {
  return `<a href="${url}" target="_blank" rel="noopener noreferrer">${escapeText(text)} ↗</a>`;
}

export function shotDetails(shot: Shot, night: Night) {
  const [, az, sun, distance, illum, lon, lat, sunLon] = night.sky[shot.best];
  let info: string;
  if (shot.kind === 'light') {
    const { title, cat, t, s, e } = shot.event;
    const points = shotPoints(shot).map((p) => link(p.url, p.name));
    const places = locations(title, cat).map((p) => link(p.url, p.zh || p.name));
    info = `<p>地图位置　${points.join('　')}　·　相关地貌　${places.join('　')}</p>
      <p>预报时段　${s.slice(5)} – ${e.slice(5)}<br>预报时刻　${t.slice(5)}</p>`;
  } else {
    const f = shot.feature;
    const [{ url }] = shotPoints(shot);
    const type =
      shot.kind === 'relief'
        ? `适合拍摄的太阳高度角为 ${shot.feature.low}°–${shot.feature.high}°。`
        : `${shot.margin > 2 * shot.feature.radius ? '整个地貌都在月缘以内' : '地貌中心在月缘以内，部分越过月缘'}。太阳入射角为 ${deg(90 - shot.solar)}。`;
    info = `<p>${link(url, 'LunarMap')}　${latitude(f.lat)}　${longitude(f.lon)}</p><p>${type}</p>`;
  }
  const site = shot.kind === 'light' ? '参考点' : '地貌中心';
  const data = [
    ['地月距离', `${distance.toLocaleString('zh-CN')} km`],
    ['月球照明率', `${illum.toFixed(1)}%`],
    ['月球方位角', deg(az)],
    ['观测站的太阳高度角', deg(sun)],
    ['天平动经度', longitude(lon)],
    ['天平动纬度', latitude(lat)],
    ['余经度', deg(colongitude(sunLon))],
    [`${site}的太阳高度角`, deg(shot.solar)],
  ];
  return `${info}<dl>${data.map(([term, value]) => `<div><dt>${term}</dt> <dd>${value}</dd></div>`).join('')}</dl>`;
}

// Curated from Tsukikage's full-disc landmarks and Lunar 100. Match exact
// catalogue names so satellite craters do not inherit the parent's priority.
const landmarkTier = new Map(
  landmarkTiers.flatMap((names, tier) => names.map((name) => [name, tier] as const)),
);

function reliefTier({ name, priority }: Catalogue['relief'][number]) {
  return landmarkTier.get(name) ?? landmarkTiers.length + (priority ? 0 : 1);
}

function reliefVisibility(shot: Extract<Shot, { kind: 'relief' }>) {
  return Math.sqrt(shot.feature.km * Math.sin(shot.margin * rad)) * shot.score;
}

// Each list contains a single kind of target. Only the default relief order
// uses the tiers. The observing windows and best times are already fixed.
export function compareRecommendations(a: Shot, b: Shot) {
  if (a.kind === 'relief' && b.kind === 'relief') {
    return (
      reliefTier(a.feature) - reliefTier(b.feature) ||
      reliefVisibility(b) - reliefVisibility(a) ||
      a.best - b.best
    );
  }
  if (a.kind === 'limb' && b.kind === 'limb') return b.margin - a.margin || a.best - b.best;
  return a.best - b.best;
}

function searchText(shot: Shot) {
  if (shot.kind === 'light') {
    const e = shot.event;
    return [e.title, e.info, ...locations(e.title, e.cat).flatMap((p) => [p.name, p.zh])].join(' ');
  }
  return [shot.feature.zh, shot.feature.name, families[shot.feature.kind]].join(' ');
}

export function setupShooting(root: HTMLElement, events: Forecast[]) {
  const months = import.meta.glob<Record<string, Night>>('../data/nights/2027-*.json', {
    import: 'default',
  });
  const catalogues = import.meta.glob<Catalogue>('../data/nights/catalogue.json', {
    import: 'default',
  });
  const get = <T extends HTMLElement>(selector: string) => root.querySelector<T>(selector)!;
  const tabs = root.querySelectorAll<HTMLButtonElement>('[data-kind]');
  const altitude = get<HTMLSelectElement>('[name=altitude]');
  const sort = get<HTMLSelectElement>('[name=sort]');
  const query = get<HTMLInputElement>('input[type=search]');
  const content = get('[data-night-content]');
  const status = get('[data-night-status]');
  const empty = get('[data-night-empty]');
  const chart = get('.night-graphic');
  const focus = get('.night-focus');
  const tabBar = get('.night-tabs');
  const groups = Array.from(tabs, (tab) => {
    const kind = tab.dataset.kind as Shot['kind'];
    const panel = get('#shots-' + kind);
    return {
      kind,
      tab,
      panel,
      list: panel.querySelector<HTMLElement>('.night-list')!,
      more: panel.querySelector<HTMLButtonElement>('.more-shots')!,
      rows: [] as Shot[],
      shown: 0,
    };
  });
  type Group = (typeof groups)[number];
  let active = groups[0];
  let day = '';
  let night: Night, catalogue: Catalogue;
  let shots: Shot[] = [];

  function time(i: number) {
    return clockTime(night.first + i * catalogue.step);
  }

  function windowLabel(shot: Shot) {
    const start = time(shot.first);
    if (shot.first === shot.last) return start;
    const end = time(shot.last);
    return start + '–' + (start.startsWith('次日') ? end.slice(3) : end);
  }

  function summary(shot: Shot, i: number) {
    const sample = night.sky[shot.best];
    const sub =
      shot.kind === 'light'
        ? locations(shot.event.title, shot.event.cat)
            .map((p) => p.zh || p.name)
            .join(' · ')
        : [
            shot.feature.name === label(shot) ? '' : shot.feature.name,
            families[shot.feature.kind],
            shot.feature.km ? +shot.feature.km.toFixed(1) + '\u00a0km' : '',
          ]
            .filter(Boolean)
            .join(' · ');
    const stage =
      shot.kind === 'relief'
        ? ` <span class="solar-stage">${shot.rising ? '月面日出后' : '月面日落前'}</span>`
        : '';
    const lighting =
      shot.kind === 'light'
        ? deg(colongitude(sample[7]))
        : shot.kind === 'limb'
          ? deg(shot.margin)
          : deg(shot.solar);
    const id = `shot-info-${shot.kind}-${i}`;
    return `<article class="shot">
      <button class="shot-row" data-shot="${i}" aria-expanded="false" aria-controls="${id}">
        <span class="shot-name"><span>${escapeText(label(shot))}${stage}</span><small>${escapeText(sub)}</small></span>
        <span class="best-time">${time(shot.best)}</span>
        <span class="shot-window">${windowLabel(shot)}</span>
        <span class="shot-alt">${deg(sample[0])}</span>
        <span class="shot-light">${lighting}</span><span class="fold" aria-hidden="true">⌄</span>
      </button>
      <div class="shot-info" id="${id}" hidden></div></article>`;
  }

  // Closing a row above the tap can move the next one behind the sticky chart.
  // Scroll only far enough to keep the newly opened details in view.
  function reveal(row: HTMLElement) {
    if (!tabBar.offsetHeight) {
      row.scrollIntoView({ block: 'nearest' });
      return;
    }
    const top = focus.offsetHeight || tabBar.offsetHeight;
    const bounds = row.getBoundingClientRect();
    const over = bounds.bottom - document.documentElement.clientHeight + 8;
    const shift = Math.min(bounds.top - top, Math.max(0, over));
    if (shift) window.scrollBy(0, shift);
  }

  // Keep the open details clear of the sticky header after rotation. If the
  // reader has already scrolled away, leave their new position alone.
  const orientation = matchMedia('(orientation: portrait)');
  let reading: HTMLElement | null = null;
  const visibility = new IntersectionObserver((entries) => {
    for (const entry of entries) {
      reading = entry.isIntersecting ? (entry.target as HTMLElement) : null;
    }
  });
  orientation.onchange = () => {
    if (reading?.offsetHeight) reveal(reading);
  };
  document.addEventListener(
    'astro:before-swap',
    () => {
      orientation.onchange = null;
      visibility.disconnect();
    },
    { once: true },
  );

  // All widths use the same groups and one selected target. Rotating a device
  // keeps the selected row, the map and the curve in sync without rebuilding.
  function select(group: Group, index = 0, toggle = false) {
    visibility.disconnect();
    reading = null;
    active = group;
    for (const item of groups) {
      item.tab.setAttribute('aria-pressed', String(item === group));
      item.panel.toggleAttribute('data-current', item === group);
    }
    const button = group.list.querySelector<HTMLButtonElement>(`[data-shot="${index}"]`);
    const expand = toggle && button?.getAttribute('aria-expanded') !== 'true';
    const previous = root.querySelector('.shot[data-selected]');
    if (previous) {
      previous.removeAttribute('data-selected');
      previous.querySelector('button')!.setAttribute('aria-expanded', 'false');
      previous.querySelector<HTMLElement>('.shot-info')!.hidden = true;
    }
    const shot = group.rows[index];
    if (button && shot) {
      const row = button.closest('article')!;
      row.setAttribute('data-selected', '');
      button.setAttribute('aria-expanded', String(expand));
      if (expand) {
        const info = row.querySelector<HTMLElement>('.shot-info')!;
        info.innerHTML = shotDetails(shot, night);
        info.hidden = false;
        visibility.observe(row);
      }
    }
    chart.innerHTML = nightGraphic(
      night,
      catalogue,
      +altitude.value,
      shot ? escapeText(label(shot)) : '',
      shot,
    );
    get('.night-note').textContent =
      {
        relief: '推荐时刻兼顾月球在观测站上空的高度角和太阳在地貌中心上空的高度角。',
        limb: '对同一地貌，优先推荐它离月缘最远的时刻。地貌中心须在月缘以内，太阳入射角为 60°–89°，月球照明率不超过 98%。',
        light: `${clairObscur} 的推荐时刻是拍摄时段内最接近预报时刻的一次采样。展开可查看地图位置、相关地貌和原始预报。`,
      }[group.kind] + '　每 5 分钟计算一次，未考虑天气和视宁度。';
  }

  function append(group: Group) {
    const { rows, shown, list, more } = group;
    const next = rows.slice(shown, shown + batch);
    list.insertAdjacentHTML('beforeend', next.map((shot, i) => summary(shot, shown + i)).join(''));
    group.shown += next.length;
    const rest = rows.length - group.shown;
    more.hidden = !rest;
    more.textContent = `再显示 ${Math.min(batch, rest)} 条　·　已显示 ${group.shown} / ${rows.length}`;
  }

  function filter() {
    const search = query.value.trim().toLowerCase();
    const matched = search
      ? shots.filter((shot) => searchText(shot).toLowerCase().includes(search))
      : shots;
    empty.hidden = matched.length > 0;
    if (!matched.length) {
      const highest = Math.max(...night.sky.map((s) => s[0]));
      empty.textContent =
        highest < +altitude.value
          ? `当晚月球的最高高度角为 ${deg(highest)}，未达到 ${altitude.value}°。`
          : search
            ? '没有匹配的目标，请调整筛选条件。'
            : '当晚没有符合条件的拍摄时段。';
    }
    for (const group of groups) {
      const { kind, tab, panel, list, more } = group;
      const rows = matched.filter((s) => s.kind === kind);
      rows.sort((a, b) =>
        sort.value === 'time'
          ? a.best - b.best
          : sort.value === 'height'
            ? night.sky[b.best][0] - night.sky[a.best][0]
            : compareRecommendations(a, b),
      );
      group.rows = rows;
      group.shown = 0;
      for (const el of [tab, panel])
        el.querySelector('[data-count]')!.textContent = String(rows.length);
      panel.querySelector('.night-scroll')!.scrollTop = 0;
      if (!rows.length) {
        const reason = search ? '没有匹配的目标。' : '当晚没有适合拍摄的时段。';
        list.innerHTML = matched.length ? `<p class="empty">${reason}</p>` : '';
        more.hidden = true;
        continue;
      }
      const metric =
        kind === 'limb' ? '到月缘的角距离' : kind === 'light' ? '余经度' : '月面太阳高度角';
      list.innerHTML = `<div class="shot-row shot-labels"><span>目标</span><span>推荐时刻</span>
        <span>拍摄时段</span><span>月球高度角</span><span>${metric}</span></div>`;
      append(group);
    }
    select(active.rows.length ? active : (groups.find((g) => g.rows.length) ?? active));
  }

  function calculate() {
    if (content.hidden) return;
    shots = planNight(day, night, catalogue, events, +altitude.value);
    filter();
  }

  async function show(date: string) {
    if (date === day && !content.hidden) return;
    day = date;
    content.hidden = true;
    status.textContent = '正在读取当晚星历…';
    try {
      const [data, month] = await Promise.all([
        catalogues['../data/nights/catalogue.json'](),
        months[`../data/nights/${day.slice(0, 7)}.json`](),
      ]);
      if (day !== date) return;
      catalogue = data;
      night = month[day];
    } catch {
      if (day === date) status.innerHTML = '未能读取当晚星历。<button>重新加载</button>';
      return;
    }
    const next = new Date(Date.parse(day + 'T00:00:00Z') + 86_400_000);
    const morning =
      (next.getUTCFullYear() !== +day.slice(0, 4) ? next.getUTCFullYear() + ' 年 ' : '') +
      `${next.getUTCMonth() + 1} 月 ${next.getUTCDate()} 日`;
    const end = (night.first + (night.sky.length - 1) * catalogue.step) % 1440;
    get('[data-dark]').innerHTML =
      `<span>${+day.slice(5, 7)} 月 ${+day.slice(8)} 日 ${time(0)} –</span> <span>${morning} ${clockTime(end)}</span>`;
    status.textContent = '';
    content.hidden = false;
    calculate();
  }

  for (const group of groups) {
    group.tab.onclick = () => {
      if (active === group) return;
      select(group);
      // Switching categories from deep in one list starts the next at its first row.
      const delta = group.panel.getBoundingClientRect().top - tabBar.getBoundingClientRect().bottom;
      if (delta < 0) window.scrollBy(0, delta);
    };
    group.more.onclick = () => append(group);
    group.list.onclick = (event) => {
      if (!(event.target instanceof Element)) return;
      const button = event.target.closest<HTMLButtonElement>('[data-shot]');
      if (!button) return;
      select(group, Number(button.dataset.shot), true);
      if (button.getAttribute('aria-expanded') === 'true') reveal(button.closest('article')!);
    };
  }
  altitude.onchange = calculate;
  sort.onchange = query.oninput = filter;
  query.onkeydown = (event) => {
    if (event.key === 'Enter' && !event.isComposing) query.blur();
  };
  status.onclick = () => void show(day);
  function reset() {
    active = groups[0];
    day = '';
    altitude.value = '15';
    sort.value = 'rank';
    query.value = '';
  }
  return { show, reset };
}
