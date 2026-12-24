import { eventPoints, locations } from './lunar-places';

type Day = {
  lunar: string;
  illum: number;
  age: number;
  rise?: string;
  transit?: string;
  set?: string;
};
type Forecast = {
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
type CalendarData = {
  rows: Forecast[];
  days: Record<string, Day>;
  menu: string[];
  targets: string[];
};
const date = (s: string) => s.slice(0, 10);
const month = (s: string) => s.slice(5, 7);
const includesDay = (r: Forecast, d: string) => date(r.s) <= d && date(r.e) >= d;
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
];

function phaseIcon(day: Day) {
  const k = 1 - day.illum / 50;
  const arc = k === 0 ? 'L11 2' : `A${Math.abs(9 * k)} 9 0 0 ${k > 0 ? 0 : 1} 11 2`;
  return `<svg class="phase" aria-hidden="true" viewBox="0 0 22 22">
 <circle cx="11" cy="11" r="9" />
 <path transform="rotate(${day.age > 14.765 ? 180 : 0} 11 11)" d="M11 2A9 9 0 0 1 11 20${arc}Z"/></svg>`;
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
    return `<a href="${place.url}" target="_blank" rel="noopener noreferrer" title="${hint}">${escapeText(label)}</a>`;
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
  const time = single ? '' : '代表时刻 ' + r.t.slice(same ? 11 : 5) + '　';
  const tag = r.ref === '共同' ? '' : escapeText(r.ref);
  return `<article class="forecast">
  <h3>${heading} <small>${tag}</small></h3>
  <time datetime="${r.s.replace(' ', 'T')}+08:00">${start}${end}</time>
  <p>${info}</p>
  <details><summary>${time}月高 ${r.alt}°</summary>
  <p>地心 / 站心　${r.gd} / ${r.sd} km<br>视直径　${r.ga}′ / ${r.sa}′<br>照明率　${r.gi}% / ${r.si}%<br>本站月球方位 ${r.az}°　太阳高度 ${r.sun}°<br>${escapeText(r.src)}</p>
  </details></article>`;
}

function calendarGrid(data: CalendarData, rows: Forecast[], day: string) {
  const days = Object.keys(data.days).filter((d) => month(d) === month(day));
  const current = rows.filter((r) => date(r.s) <= days[days.length - 1] && date(r.e) >= days[0]);
  const offset = (new Date(days[0] + 'T00:00:00Z').getUTCDay() + 6) % 7;
  const weekdays = [...'一二三四五六日'].map((w) => `<span>周${w}</span>`).join('');
  const cells = days
    .map((d) => {
      const events = current.filter((r) => includesDay(r, d));
      const top = priority.map((c) => events.find((r) => r.cat === c)).find(Boolean);
      const title = (top?.title.split(' · ')[0] || '')
        .replace('Cheshire Moon', 'Cheshire')
        .replace('全年视直径', '视直径')
        .replace('（约）', '');
      const y = data.days[d];
      return `<button data-date="${d}" aria-pressed="${d === day}" aria-label="${d}，${events.length} 条">
    <span class="number">${Number(d.slice(8))}${phaseIcon(y)}</span>
    <span class="lunar">${escapeText(y.lunar)}</span>
    <span class="feature">${escapeText(title)}</span>
    <span class="count">${events.length ? events.length + ' 条' : ''}</span>
   </button>`;
    })
    .join('');
  return `<section class="month-view"><div class="caption"><h2>${Number(month(day))} 月</h2><small>本月 ${current.length} 条　·　全年 ${rows.length} 条</small></div>
  <div class="dates">${weekdays}${'<i></i>'.repeat(offset)}${cells}${'<i></i>'.repeat((7 - ((offset + days.length) % 7)) % 7)}</div></section>`;
}

function agenda(data: CalendarData, rows: Forecast[], day: string, empty: string) {
  const events = rows.filter((r) => includesDay(r, day));
  const y = data.days[day];
  return `<section class="agenda"><div class="caption" aria-live="polite">
 <h2>${+month(day)} 月 ${+day.slice(8)} 日</h2><small>${escapeText(y.lunar)}　${y.illum}%　·　${events.length} 条</small></div>
 <div class="times"><span>月升 ${y.rise || '—'}</span><span>中天 ${y.transit || '—'}</span><span>月落 ${y.set || '—'}</span></div>
 <div class="entries">${events.map((r) => eventRow(r)).join('') || empty}</div></section>`;
}

function setup(root: HTMLElement) {
  const get = <T extends HTMLElement>(selector: string) => root.querySelector<T>(selector)!;
  const data: CalendarData = JSON.parse(get('script[type="application/json"]').textContent!);
  const category = get<HTMLSelectElement>('[name=category]');
  const origin = get<HTMLSelectElement>('[name=origin]');
  const query = get<HTMLInputElement>('input');
  const output = get('.results');
  const months = get('.months');
  const tone = get('[data-tone]'),
    flat = get('[data-flat]');
  const views = root.querySelectorAll<HTMLButtonElement>('[data-view]');
  const today = new Date(Date.now() + 8 * 3600_000).toISOString().slice(0, 10);
  const initialDay = today in data.days ? today : '2027-01-22';
  let day = initialDay,
    view = 'month';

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
    const search = query.value.trim().toLowerCase();
    const rows = data.rows.filter(
      (r) =>
        (!category.value || r.cat === category.value) &&
        (!origin.value || r.ref === origin.value || r.ref === '共同') &&
        (!search ||
          [
            eventTitle(r),
            r.info,
            r.key,
            r.cat,
            r.ref,
            r.s,
            r.e,
            r.t,
            ...locations(r.title, r.cat).flatMap((p) => [p.name, p.zh]),
          ]
            .join(' ')
            .toLowerCase()
            .includes(search)),
    );
    for (const btn of views) btn.setAttribute('aria-pressed', String(view === btn.dataset.view));
    months.hidden = view !== 'month';
    const empty = `<p class="empty">${category.value === '月掩行星' ? '2027 年地心和本站均无月掩行星。' : '没有符合条件的事件。'}</p>`;
    if (view === 'year') {
      output.innerHTML = `<section class="list"><div class="caption"><h2>全年清单</h2><small aria-live="polite">${rows.length} 条</small></div>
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
              return count ? key + ' ' + count : '';
            })
            .filter(Boolean);
          return `<button data-category="${value}">${value}<strong>${list.length}</strong><small>${totals.join('　')}</small></button>`;
        })
        .join('');
      const focus = rows.filter(
        (r) => r.cat === '月食' || (r.cat === '月面大小' && /满月|月亮|全年/.test(r.title)),
      );
      const unique = (cat: string) =>
        new Set(rows.filter((r) => r.cat === cat).map((r) => r.key)).size;
      output.innerHTML = `<section class="list"><div class="caption"><h2>年度概览</h2><small>${rows.length} 条</small></div>
    <div class="statistics">${stats}</div><div class="times">Clair-Obscur Events ${unique('Clair-Obscur Events')} / ${data.menu.length} 项　·　极端天平动 ${unique('极端天平动')} / ${data.targets.length} 个目标</div>
    <div class="caption"><h2>月食与月面大小</h2></div>${focus.map((r) => eventRow(r, true)).join('') || empty}</section>`;
      return;
    }
    if (pick === 'month' || (pick === 'first' && !rows.some((r) => includesDay(r, day)))) {
      const candidate = Object.keys(data.days).find(
        (d) => month(d) === month(day) && rows.some((r) => includesDay(r, d)),
      );
      day = candidate || (pick === 'first' && rows.length ? date(rows[0].s) : day);
    }
    for (const btn of months.querySelectorAll('button'))
      btn.setAttribute('aria-pressed', String(month(day) === btn.dataset.month));
    output.innerHTML = `<div class="spread">${calendarGrid(data, rows, day)}${agenda(data, rows, day, empty)}</div>`;
  }
  for (const btn of views)
    btn.onclick = () => {
      view = btn.dataset.view!;
      render(view === 'month' ? 'first' : 'current');
    };
  for (const btn of months.querySelectorAll('button'))
    btn.onclick = () => {
      day = '2027-' + btn.dataset.month + '-01';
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
  category.onchange = origin.onchange = () => render('first');
  query.oninput = () => {
    view = 'year';
    render();
  };
  get('[data-reset]').onclick = () => {
    category.value = origin.value = query.value = '';
    view = 'month';
    day = initialDay;
    render();
  };
  render();
}

document.addEventListener('astro:page-load', () => {
  const calendar = document.querySelector<HTMLElement>('moon-calendar');
  if (calendar) setup(calendar);
});
