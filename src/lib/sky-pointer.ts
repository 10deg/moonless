// Use one selection for mouse hover and touch taps, including on hybrid devices.
export function createSkyPointer(
  regionAt: (x: number, y: number) => number | undefined,
  onChange: (id?: number, x?: number, y?: number) => void,
  canSelect: (event: PointerEvent) => boolean,
) {
  let selected: number | undefined;
  let start: PointerEvent | undefined;
  let pinned = false;

  function select(id?: number, x?: number, y?: number) {
    if (selected === id) return;
    selected = id;
    onChange(id, x, y);
  }
  function clear() {
    start = undefined;
    pinned = false;
    select();
  }
  function moved(event: PointerEvent, from: PointerEvent) {
    return Math.hypot(event.clientX - from.clientX, event.clientY - from.clientY) > 12;
  }

  return {
    get selected() {
      return selected;
    },
    reset() {
      start = undefined;
      pinned = false;
      selected = undefined;
    },
    clear,
    down(event: PointerEvent) {
      if (event.pointerType !== 'touch') return;
      // A second finger cancels the first tap, leaving pinch zoom to the browser.
      if (!event.isPrimary || !canSelect(event)) return clear();
      start = event;
    },
    move(event: PointerEvent) {
      if (event.pointerType === 'touch') {
        if (start && moved(event, start)) clear();
        return;
      }
      if (event.buttons || !canSelect(event)) return clear();
      pinned = false;
      const { clientX: x, clientY: y } = event;
      select(regionAt(x, y), x, y);
    },
    up(event: PointerEvent) {
      if (!start || start.pointerId !== event.pointerId) return;
      const from = start;
      start = undefined;
      if (moved(event, from) || event.timeStamp - from.timeStamp > 500 || !canSelect(event))
        return clear();
      const { clientX: x, clientY: y } = event;
      const id = regionAt(x, y);
      const next = pinned && selected === id ? undefined : id;
      pinned = next !== undefined;
      select(next, x, y);
    },
    leave(event: PointerEvent) {
      // Touch pointers leave the document immediately after each pointerup.
      if (event.pointerType !== 'touch' && !pinned) clear();
    },
    scroll() {
      if (pinned || start) clear();
    },
  };
}
