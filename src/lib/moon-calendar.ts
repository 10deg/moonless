import { eventPoints, locations } from './lunar-places';
import { moonPhase, phasePath } from './moon-phase';
import {
  archiveTitle,
  categories,
  clairObscur,
  isDailyEvent,
  recommendationTitle,
} from './moon-labels';
import { isSurfaceEvent } from './lunar-night';
import { setupShooting } from './moon-shooting';

type Day = {
  lunar: string;
  illum: number;
  rise?: string;
  transit?: string;
  set?: string;
};
export type Forecast = {
  cat: string;
  title: string;
  ref: string;
  t: string;
  s: string;
  e: string;
  info: string;
  src: string;
  key: string;
  alt: number;
  az: number;
  sun: number;
  gd: number;
  sd: number;
  ga: number;
  sa: number;
  gi: number;
  si: number;
};
export type CalendarData = {
  rows: Forecast[];
  days: Record<string, Day>;
  followingMorning?: Forecast[];
};
const date = (s: string) => s.slice(0, 10);
const month = (s: string) => s.slice(5, 7);
const isLibration = (r: Forecast) => r.cat === '极端天平动';
const displayStart = (r: Forecast) => (isLibration(r) ? r.t : r.s);
const overlaps = (r: Forecast, first: string, last = first) =>
  date(displayStart(r)) <= last && date(isLibration(r) ? r.t : r.e) >= first;
const escapeText = (s: string) =>
  s.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;');
const priority = [
  '月食',
  '相位',
  '月掩行星',
  '月面大小',
  '行星合月',
  '极低照明率',
  'Cheshire Moon',
  clairObscur,
];

function phaseIcon(day: string, illum: number) {
  const { waning } = moonPhase(Date.parse(day + 'T12:00:00+08:00'));
  return `<svg class="phase" aria-hidden="true" viewBox="0 0 22 22">
 <circle cx="11" cy="11" r="9" />
 <path d="${phasePath(illum, waning)}"/></svg>`;
}

function eventTitle(r: Forecast) {
  return r.cat === '极端天平动' ? '天平动目标 · ' + r.title : r.title;
}

function eventRow(r: Forecast, wide = false) {
  const places = locations(r.title, r.cat);
  function link(place: (typeof places)[number], label: string) {
    const hint = escapeText('LunarMap · ' + place.name + ' · ' + place.zh).replaceAll(
      '"',
      '&quot;',
    );
    return `<a href="${place.url}" target="_blank" rel="noopener noreferrer" aria-description="${hint}">${escapeText(label)}</a>`;
  }
  let heading = escapeText(eventTitle(r));
  let info = escapeText(r.info);
  if (places.length) {
    const first = places[0];
    const names = places.map((p) => link(p, p.name)).join(' · ');
    if (r.cat === '极端天平动') {
      heading = '天平动目标 · ' + link(first, r.title);
      info = link(first, r.key) + escapeText(r.info.slice(r.key.length));
    } else {
      heading = eventPoints(r.title)
        .map((point, i) => link(point, i ? point.name.slice(6) : point.name))
        .join('/');
      const prefix = r.info.startsWith('余经度')
        ? escapeText(r.info.split(' · ')[0])
        : r.title === 'Lunar X/V/L'
          ? escapeText(r.info)
          : '';
      info = (prefix ? prefix + ' · ' : '') + names;
    }
  }
  const single = r.s === r.e,
    same = date(r.s) === date(r.e);
  const start = r.s.slice(wide || !same ? 5 : 11);
  const end = single ? '' : ' – ' + r.e.slice(same ? 11 : 5);
  const primary = isLibration(r) ? '最佳时刻 ' + r.t.slice(wide ? 5 : 11) : start + end;
  const referenceTime = r.cat === '月食' ? '食甚' : '预报时刻';
  const time = isLibration(r)
    ? '起止时间 ' + start + end + '　'
    : single
      ? ''
      : referenceTime + ' ' + r.t.slice(same ? 11 : 5) + '　';
  const tag =
    !wide && r.cat === clairObscur ? clairObscur : r.ref === '共同' ? '' : escapeText(r.ref);
  return `<article class="forecast">
  <h3>${heading} <small>${tag}</small></h3>
  <time datetime="${displayStart(r).replace(' ', 'T')}+08:00">${primary}</time>
  <p>${info}</p>
  <details><summary>${time}<span>月球高度角 ${r.alt}°</span></summary>
  <table aria-label="地心和站心数据">
    <thead><tr><th scope="col">项目</th><th scope="col">地心</th><th scope="col">站心</th></tr></thead>
    <tbody>
      <tr><th scope="row">地月距离</th><td>${r.gd} km</td><td>${r.sd} km</td></tr>
      <tr><th scope="row">月球视直径</th><td>${r.ga}′</td><td>${r.sa}′</td></tr>
      <tr><th scope="row">月球照明率</th><td>${r.gi}%</td><td>${r.si}%</td></tr>
    </tbody>
  </table>
  <p>月球方位角 ${r.az}°　太阳高度角 ${r.sun}°<br>数据来源　${escapeText(r.src)}</p>
  </details></article>`;
}

function calendarGrid(data: CalendarData, rows: Forecast[], day: string) {
  const days = Object.keys(data.days).filter((d) => month(d) === month(day));
  const current = rows.filter((r) => overlaps(r, days[0], days[days.length - 1]));
  const offset = (new Date(days[0] + 'T00:00:00Z').getUTCDay() + 6) % 7;
  const weekdays = [...'一二三四五六日'].map((w) => `<span>周${w}</span>`).join('');
  const cells = days
    .map((d) => {
      const events = current.filter((r) => overlaps(r, d));
      const top = priority.map((c) => events.find((r) => r.cat === c)).find(Boolean);
      const title = top?.title || '';
      const caption = title.split(' · ').map(escapeText).join('<br>');
      const y = data.days[d];
      return `<button data-date="${d}" aria-pressed="${d === day}" aria-label="${d}，${events.length} 条${title ? '，' + escapeText(title).replaceAll('"', '&quot;') : ''}">
    <span class="number">${Number(d.slice(8))}${phaseIcon(d, y.illum)}</span>
    <span class="lunar">${escapeText(y.lunar)}</span>
    <span class="feature${top?.cat === clairObscur ? ' clair' : ''}">${caption}</span>
    <span class="count">${events.length ? events.length + ' 条' : ''}</span>
   </button>`;
    })
    .join('');
  return `<section class="month-view"><div class="caption"><h2>${Number(month(day))} 月</h2><small>本月 ${current.length} 条　·　全年 ${rows.length} 条</small></div>
  <div class="dates">${weekdays}${'<i></i>'.repeat(offset)}${cells}${'<i></i>'.repeat((7 - ((offset + days.length) % 7)) % 7)}</div></section>`;
}

function agenda(data: CalendarData, rows: Forecast[], day: string, empty: string) {
  const events = rows.filter((r) => overlaps(r, day));
  const y = data.days[day];
  return `<section class="agenda"><div class="caption" aria-live="polite">
 <h2>${+month(day)} 月 ${+day.slice(8)} 日</h2><small>${escapeText(y.lunar)}　${y.illum}%　·　${events.length} 条</small></div>
 <div class="times"><span>月升 ${y.rise || '—'}</span><span>中天 ${y.transit || '—'}</span><span>月落 ${y.set || '—'}</span></div>
 <div class="entries">${events.map((r) => eventRow(r)).join('') || empty}</div></section>`;
}

function setup(root: HTMLElement) {
  const get = <T extends HTMLElement>(selector: string) => root.querySelector<T>(selector)!;
  const data: CalendarData = JSON.parse(get('script[type="application/json"]').textContent!);
  const events = data.rows.filter((r) => !isSurfaceEvent(r));
  const daily = data.rows.filter(isDailyEvent);
  const surface = data.rows.filter(isSurfaceEvent);
  const panel = get('.night-plan');
  const planner = setupShooting(panel, surface.concat(data.followingMorning ?? []));
  const category = get<HTMLSelectElement>('[name=category]');
  const dailyOption = new Option(clairObscur, clairObscur);
  const surfaceCategory = get<HTMLSelectElement>('[name=surface]');
  const origin = get<HTMLSelectElement>('[name=origin]');
  const query = get<HTMLInputElement>('.tools input[type=search]');
  const dateInput = get<HTMLInputElement>('.night-nav input');
  const year = dateInput.min.slice(0, 4);
  const earlier = get<HTMLButtonElement>('[data-shift="-1"]');
  const later = get<HTMLButtonElement>('[data-shift="1"]');
  const archive = get('[data-archive]');
  const back = get('[data-return-night]');
  const output = get('.results');
  const months = get('.months');
  const tone = get('[data-tone]'),
    flat = get('[data-flat]');
  const views = root.querySelectorAll<HTMLButtonElement>('[data-view]');
  function defaultDay() {
    const today = new Date(Date.now() + 8 * 3600_000).toISOString().slice(0, 10);
    return today in data.days ? today : dateInput.min;
  }
  const params = new URLSearchParams(location.search);
  const selected = params.get('date') || '';
  let view = 'month';
  let day = Object.hasOwn(data.days, selected) ? selected : defaultDay();
  // Older preview links still land directly on the recommendations below the calendar.
  let jumpToNight = params.get('view') === 'shoot' || location.hash === '#shoot';

  function changeView(next: string) {
    const resumeSearch = next === 'month' && (view === 'year' || view === 'overview');
    if ((view === 'archive') !== (next === 'archive')) {
      origin.value = query.value = surfaceCategory.value = '';
    }
    view = next;
    render(resumeSearch ? 'first' : 'current');
  }

  function appearance(light: boolean, solid: boolean) {
    root.toggleAttribute('light', light);
    root.toggleAttribute('solid', solid);
    tone.setAttribute('aria-pressed', String(light));
    flat.setAttribute('aria-pressed', String(solid));
    document
      .querySelector('meta[name="theme-color"]')
      ?.setAttribute('content', getComputedStyle(document.documentElement).backgroundColor);
    window.dispatchEvent(new Event('themechange'));
  }
  const storageKey = 'moonless.calendar.appearance';
  try {
    const saved = JSON.parse(localStorage.getItem(storageKey) || '{}');
    appearance(saved.light === true, saved.solid === true);
  } catch {
    appearance(false, false);
  }
  for (const button of [tone, flat])
    button.onclick = () => {
      const light = root.hasAttribute('light') !== (button === tone);
      const solid = root.hasAttribute('solid') !== (button === flat);
      appearance(light, solid);
      try {
        localStorage.setItem(storageKey, JSON.stringify({ light, solid }));
      } catch {
        /* Keep in memory. */
      }
    };

  function render(pick: 'current' | 'first' | 'month' = 'current') {
    const annual = view === 'archive';
    for (const btn of views) btn.setAttribute('aria-pressed', String(view === btn.dataset.view));
    months.hidden = view !== 'month';
    panel.hidden = view !== 'month';
    category.hidden = annual;
    surfaceCategory.hidden = !annual;
    back.hidden = !annual;
    query.placeholder = annual ? '地貌、事件或日期' : '事件或日期';
    query.setAttribute(
      'aria-label',
      annual ? `搜索${archiveTitle}中的地貌、事件或日期` : '搜索全年事件或日期',
    );
    const search = query.value.trim().toLowerCase();
    // Searching from the calendar opens the list. Keep its daily events searchable.
    const includeDaily = view === 'month' || (view === 'year' && !!search);
    if (includeDaily && !dailyOption.parentNode) category.add(dailyOption);
    if (!includeDaily && !annual) dailyOption.remove();
    const filter = annual ? surfaceCategory.value : category.value;
    const source = annual ? surface : includeDaily ? daily : events;
    const rows = source.filter(
      (r) =>
        (!filter || r.cat === filter) &&
        (!origin.value || r.ref === origin.value || r.ref === '共同') &&
        (!search ||
          [
            eventTitle(r),
            r.info,
            r.key,
            r.cat,
            categories[r.cat],
            r.ref,
            ...(isLibration(r) ? [] : [r.s, r.e]),
            r.t,
            ...locations(r.title, r.cat).flatMap((p) => [p.name, p.zh]),
          ]
            .join(' ')
            .toLowerCase()
            .includes(search)),
    );
    rows.sort((a, b) => displayStart(a).localeCompare(displayStart(b)));
    const noOccultations = filter === '月掩行星' && !events.some((row) => row.cat === filter);
    const empty = `<p class="empty">${noOccultations ? `按地心和站心计算，${year} 年均无月掩行星。` : '没有符合条件的事件。'}</p>`;
    if (view === 'year' || annual) {
      output.innerHTML = `<section class="list"><div class="caption"><h2>${annual ? archiveTitle : '全年清单'}</h2><small aria-live="polite">${rows.length} 条</small></div>
    ${annual ? `<p class="archive-note">年表包含白天和月球在地平线以下的时段。请在「${recommendationTitle}」中查看当晚适合拍摄的时段。</p>` : ''}
    <div class="entries">${rows.map((r) => eventRow(r, true)).join('') || empty}</div></section>`;
      return;
    }
    if (view === 'overview') {
      const stats = Array.from(category.options)
        .slice(1)
        .map(({ value }) => {
          const list = rows.filter((r) => r.cat === value);
          const totals = ['地心', '站心', '共同']
            .map((key) => {
              const count = list.filter((r) => r.ref === key).length;
              return count ? (key === '共同' ? '地心和站心共用' : key) + ' ' + count : '';
            })
            .filter(Boolean);
          return `<button data-category="${value}">${categories[value]}<strong>${list.length}</strong><small>${totals.join('　')}</small></button>`;
        })
        .join('');
      const focus = rows.filter(
        (r) => r.cat === '月食' || (r.cat === '月面大小' && /满月|月亮|全年/.test(r.title)),
      );
      output.innerHTML = `<section class="list"><div class="caption"><h2>年度概览</h2><small>${rows.length} 条</small></div>
    <div class="statistics">${stats}</div>
    <div class="caption"><h2>月食与月球视直径</h2></div>${focus.map((r) => eventRow(r, true)).join('') || empty}</section>`;
      return;
    }
    if (pick === 'month' || (pick === 'first' && !rows.some((r) => overlaps(r, day)))) {
      const candidate = Object.keys(data.days).find(
        (d) => month(d) === month(day) && rows.some((r) => overlaps(r, d)),
      );
      // An event continuing from December can start outside this calendar.
      const first = pick === 'first' && rows.length ? date(displayStart(rows[0])) : day;
      day = candidate || (first < dateInput.min ? dateInput.min : first);
    }
    for (const btn of months.querySelectorAll('button'))
      btn.setAttribute('aria-pressed', String(month(day) === btn.dataset.month));
    output.innerHTML = `<div class="spread">${calendarGrid(data, rows, day)}${agenda(data, rows, day, empty)}</div>`;
    dateInput.value = day;
    earlier.disabled = day === dateInput.min;
    later.disabled = day === dateInput.max;
    const url = new URL(location.href);
    if (jumpToNight) url.searchParams.set('view', 'shoot');
    else {
      if (url.searchParams.get('view') === 'shoot') url.searchParams.delete('view');
      if (url.hash === '#shoot') url.hash = '';
    }
    if (jumpToNight || day !== defaultDay()) url.searchParams.set('date', day);
    else url.searchParams.delete('date');
    if (url.href !== location.href) history.replaceState(history.state, '', url);
    const ready = planner.show(day);
    if (jumpToNight) {
      const requested = day;
      jumpToNight = false;
      void ready.then(() => {
        if (!panel.hidden && day === requested) panel.scrollIntoView({ block: 'start' });
      });
    }
  }
  for (const btn of views) btn.onclick = () => changeView(btn.dataset.view!);
  archive.onclick = () => {
    changeView('archive');
    get('.tools').scrollIntoView({ block: 'start' });
    back.focus({ preventScroll: true });
  };
  back.onclick = () => {
    jumpToNight = true;
    changeView('month');
    archive.focus({ preventScroll: true });
  };
  function changeNight() {
    if (Object.hasOwn(data.days, dateInput.value)) day = dateInput.value;
    jumpToNight = true;
    render();
  }
  for (const btn of [earlier, later]) {
    btn.onclick = () => {
      dateInput.stepUp(Number(btn.dataset.shift));
      changeNight();
    };
  }
  dateInput.onchange = changeNight;
  for (const btn of months.querySelectorAll('button'))
    btn.onclick = () => {
      day = year + '-' + btn.dataset.month + '-01';
      render('month');
    };
  output.onclick = (e) => {
    if (!(e.target instanceof Element)) return;
    const button = e.target.closest('button');
    if (button?.dataset.date) {
      day = button.dataset.date;
      render();
      get(`[data-date="${day}"]`).focus({ preventScroll: true });
      if (matchMedia('(max-width: 800px)').matches)
        get('.agenda').scrollIntoView({ block: 'start' });
    } else if (button?.dataset.category) {
      category.value = button.dataset.category;
      view = 'year';
      render();
    }
  };
  category.onchange = origin.onchange = surfaceCategory.onchange = () => render('first');
  query.oninput = () => {
    if (view !== 'archive') view = 'year';
    render();
  };
  get('[data-reset]').onclick = () => {
    category.value = surfaceCategory.value = origin.value = query.value = '';
    planner.reset();
    view = 'month';
    day = defaultDay();
    render();
  };
  render();
}

document.addEventListener('astro:page-load', () => {
  const calendar = document.querySelector<HTMLElement>('moon-calendar');
  if (calendar) setup(calendar);
});
