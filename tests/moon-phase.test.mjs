import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { moonPhase, phasePath } from '../src/lib/moon-phase.ts';

const calendars = [2026, 2027].map((year) =>
  JSON.parse(readFileSync(new URL(`../src/data/moon-${year}.json`, import.meta.url), 'utf8')),
);

test('the moon icon matches the forecast at Beijing noon across both years', () => {
  const rows = calendars.flatMap((calendar) => calendar.rows);
  const days = Object.assign({}, ...calendars.map((calendar) => calendar.days));
  const changes = rows.filter((r) => r.cat === '相位' && ['朔月', '满月'].includes(r.title));
  for (const [day, forecast] of Object.entries(days)) {
    const noon = day + ' 12:00:00';
    const phase = moonPhase(Date.parse(day + 'T12:00:00+08:00'));
    assert.ok(Math.abs(phase.illum - forecast.illum) < 0.5, day);
    const last = changes.findLast((r) => r.t <= noon);
    // Before the first full moon of January 2026, the Moon is still waxing.
    assert.equal(phase.waning, last?.title === '满月', day);
  }
});

test('the lit side switches from right to left between quarters', () => {
  assert.equal(phasePath(50, false), 'M11 2A9 9 0 0 1 11 20L11 2Z');
  assert.equal(phasePath(50, true), 'M11 2A9 9 0 0 0 11 20L11 2Z');
});

test('the terminator curves inward for crescents and outward for gibbous moons', () => {
  assert.equal(phasePath(25, false), 'M11 2A9 9 0 0 1 11 20A4.5 9 0 0 0 11 2Z');
  assert.equal(phasePath(75, true), 'M11 2A9 9 0 0 0 11 20A4.5 9 0 0 0 11 2Z');
});
