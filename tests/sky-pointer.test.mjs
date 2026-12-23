import assert from 'node:assert/strict';
import test from 'node:test';
import { createSkyPointer } from '../src/lib/sky-pointer.ts';

function touch(x, extra = {}) {
  return {
    pointerType: 'touch',
    pointerId: 1,
    isPrimary: true,
    clientX: x,
    clientY: 140,
    timeStamp: 0,
    ...extra,
  };
}

function setup() {
  const events = [];
  const pointer = createSkyPointer(
    (x) => (x < 200 ? 0 : 1),
    (id) => events.push(id),
    (event) => !event.blocked,
  );
  function tap(x) {
    pointer.down(touch(x));
    pointer.move(touch(x + 2));
    pointer.up(touch(x, { timeStamp: 140 }));
    pointer.leave(touch(x));
  }
  return { pointer, events, tap };
}

test('a tap pins the region across touch leave, switches regions, and a second tap dismisses', () => {
  const { pointer, events, tap } = setup();
  tap(140);
  assert.equal(pointer.selected, 0);
  tap(220);
  tap(310);
  assert.deepEqual(events, [0, 1, undefined]);
});

test('dragging back to the original point, long press, pinch and cancellation do not select', () => {
  const { pointer, events } = setup();
  pointer.down(touch(140));
  pointer.move(touch(140, { clientY: 200 }));
  pointer.up(touch(140));
  pointer.down(touch(140));
  pointer.up(touch(140, { timeStamp: 600 }));
  pointer.down(touch(140));
  pointer.down(touch(200, { isPrimary: false, pointerId: 2 }));
  pointer.up(touch(200, { isPrimary: false, pointerId: 2 }));
  pointer.up(touch(140));
  pointer.down(touch(140));
  pointer.clear();
  pointer.up(touch(140));
  assert.deepEqual(events, []);
});

test('controls, scrolling and page changes cannot leave a tap pending', () => {
  const { pointer, events, tap } = setup();
  tap(250);
  pointer.scroll();
  pointer.down(touch(90, { blocked: true }));
  pointer.up(touch(90));
  pointer.down(touch(90));
  pointer.up(touch(90, { blocked: true }));
  pointer.down(touch(90));
  pointer.reset();
  pointer.up(touch(90));
  assert.deepEqual(events, [1, undefined]);
});

test('mouse hover still works after touch and touch can pin a hovered region', () => {
  const { pointer, events, tap } = setup();
  const mouse = (x) => touch(x, { pointerType: 'mouse' });
  pointer.move(mouse(40));
  tap(40);
  pointer.leave(mouse(40));
  assert.equal(pointer.selected, 0);
  pointer.move(mouse(220));
  pointer.leave(mouse(220));
  assert.deepEqual(events, [0, 1, undefined]);
});
