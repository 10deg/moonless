import assert from 'node:assert/strict';
import test from 'node:test';
import { phases } from '../src/lib/blog-moon.ts';
import { chooseReading } from '../src/lib/poem-selection.ts';

test('every poem is reachable, with no immediate repeat on a new visit', (t) => {
  const ids = ['la-luna', '月夜', 'everness', '梦天'];
  let sample = 0;
  t.mock.method(Math, 'random', () => sample);
  for (const previous of [undefined, ...ids]) {
    const available = ids.filter((id) => id !== previous);
    for (const [i, id] of available.entries()) {
      sample = (i + 0.5) / available.length;
      assert.equal(chooseReading(ids, previous).poem, id);
    }
  }
});

test('each poem can draw any of the seven menu phases, skipping the last one', (t) => {
  let sample = 0;
  t.mock.method(Math, 'random', () => sample);
  for (const previousPhase of [undefined, ...phases]) {
    const available = phases.filter((phase) => phase !== previousPhase);
    for (const [i, phase] of available.entries()) {
      sample = (i + 0.5) / available.length;
      assert.equal(chooseReading(['月夜'], '月夜', previousPhase).poemPhase, phase);
    }
  }
});

test('history restores a poem and its last phase even after reordering the archive', () => {
  const ids = ['梦天', 'la-luna'];
  const saved = { poem: '梦天', poemPhase: 'last-quarter' };
  assert.deepEqual(chooseReading(ids, '梦天', 'last-quarter', saved), saved);
  assert.deepEqual(chooseReading(ids.toReversed(), 'la-luna', 'full', saved), saved);
  const replaced = chooseReading(['la-luna'], '梦天', 'last-quarter', saved);
  assert.equal(replaced.poem, 'la-luna');
  assert.notEqual(replaced.poemPhase, 'last-quarter');
  const legacy = chooseReading(ids, '梦天', 'full', { poem: '梦天', poemPhase: 'new' });
  assert.equal(legacy.poem, '梦天');
  assert.ok(phases.includes(legacy.poemPhase));
});

test('the poetry landing page also works with one or no published poems', () => {
  assert.equal(chooseReading(['月夜'], '月夜').poem, '月夜');
  assert.equal(chooseReading([], '月夜', 'full', { poem: '月夜' }), undefined);
});
