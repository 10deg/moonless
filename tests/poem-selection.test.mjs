import assert from 'node:assert/strict';
import test from 'node:test';
import { choosePoem } from '../src/lib/poem-selection.ts';

test('every poem is reachable, with no immediate repeat on a new visit', (t) => {
  const ids = ['la-luna', '月夜', 'everness', '梦天'];
  let sample = 0;
  t.mock.method(Math, 'random', () => sample);
  for (const previous of [undefined, ...ids]) {
    const available = ids.filter((id) => id !== previous);
    for (const [i, id] of available.entries()) {
      sample = (i + 0.5) / available.length;
      assert.equal(choosePoem(ids, previous), id);
    }
  }
});

test('history restores a poem by id even after reordering the archive', () => {
  const ids = ['梦天', 'la-luna'];
  assert.equal(choosePoem(ids, '梦天', '梦天'), '梦天');
  assert.equal(choosePoem(ids.toReversed(), 'la-luna', '梦天'), '梦天');
  assert.equal(choosePoem(ids, '梦天', 'removed'), 'la-luna');
});

test('the poetry landing page also works with one or no published poems', () => {
  assert.equal(choosePoem(['月夜'], '月夜'), '月夜');
  assert.equal(choosePoem([], '月夜', '月夜'), undefined);
});
