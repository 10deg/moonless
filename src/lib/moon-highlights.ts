import type { Forecast } from './moon-calendar';

const byTime = (a: Forecast, b: Forecast) => a.t.localeCompare(b.t);

// Rank the station forecasts at their reference times. A thin crescent close
// to sunrise or sunset can lose out to a higher Moon in a darker sky.
function crescentScore(row: Forecast) {
  return (row.alt * -row.sun) / row.si;
}

// Use the catalogue titles before forecastLabels rewrites them for the lists.
export function annualHighlights(events: Forecast[]) {
  const sizes = events.filter((r) => r.cat === '月面大小');
  const diameters = ['地心', '站心'].map((ref) => {
    const pair = ['最大满月', '最小满月'].map((label) => {
      const row = sizes.find((r) => r.ref === ref && r.title === label);
      if (!row) throw new Error(`缺少${ref}的${label}预报`);
      return {
        label,
        time: row.t,
        diameter: ref === '地心' ? row.ga : row.sa,
        distance: ref === '地心' ? row.gd : row.sd,
      };
    });
    const difference = (pair[0].diameter / pair[1].diameter - 1) * 100;
    return { ref, pair, difference };
  });

  // A full moon can meet the distance threshold at either or both origins.
  const supermoons = Map.groupBy(
    sizes.filter((r) => r.title === '超级月亮').sort(byTime),
    (r) => r.t,
  );
  const highest = events
    .filter(
      (r) => r.cat === '最高 / 最低月' && r.ref === '站心' && /^最高.+月 · 第1名$/.test(r.title),
    )
    .sort((a, b) => b.alt - a.alt || byTime(a, b));
  const occultations = events.filter((r) => r.cat === '月掩行星').sort(byTime);
  const crescents = events
    .filter((r) => r.cat === '极低照明率' && r.ref === '站心' && r.si > 0)
    .sort((a, b) => crescentScore(b) - crescentScore(a) || byTime(a, b))
    .slice(0, 5);

  return { diameters, supermoons, highest, occultations, crescents };
}
