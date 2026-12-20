import assert from 'node:assert/strict';
import test from 'node:test';
import { maxAge, refreshInterval, usableWeather, weatherTheme } from '../src/lib/weather.ts';

const dry = { weather_code: 0, rain: 0, showers: 0 };

test('liquid rainfall and showers override a dry weather code', () => {
  assert.equal(weatherTheme({ ...dry, rain: 0.1 }), 'rain');
  assert.equal(weatherTheme({ ...dry, showers: 0.1 }), 'rain');
});

test('rain, drizzle and thunderstorm codes work even when the total rounds to zero', () => {
  for (const code of [51, 53, 55, 56, 57, 61, 63, 65, 66, 67, 80, 81, 82, 95, 96, 97, 99]) {
    assert.equal(weatherTheme({ ...dry, weather_code: code }), 'rain', 'code ' + code);
  }
});

test('dry weather, fog and snow alone use stars', () => {
  for (const code of [0, 1, 2, 3, 45, 48, 71, 73, 75, 77, 85, 86]) {
    assert.equal(weatherTheme({ ...dry, weather_code: code }), 'stars', 'code ' + code);
  }
});

test('missing or invalid readings trigger fallback instead of reporting dry weather', () => {
  for (const invalid of [
    null,
    {},
    { ...dry, rain: null },
    { ...dry, showers: -1 },
    { ...dry, weather_code: NaN },
  ]) {
    assert.throws(() => weatherTheme(invalid));
  }
});

test('allow a recent reading during an outage but reject expired or malformed cache entries', () => {
  const now = Date.now();
  const last = { theme: 'rain', checkedAt: now - refreshInterval };
  assert.equal(usableWeather(last, now), true);
  assert.equal(usableWeather(last, last.checkedAt + maxAge), false);
  assert.equal(usableWeather(last, last.checkedAt - 1), false);
  assert.equal(usableWeather({ ...last, theme: 'auto' }, now), false);
  assert.equal(usableWeather(null, now), false);
});
