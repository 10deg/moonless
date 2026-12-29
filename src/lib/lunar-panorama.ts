type Point = { x: number; y: number };
type Tap = Point & { time: number };
const distance = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y);
const maxZoom = 3;

// Keep a small image centered, or stop a larger one at its outer edges.
function bound(offset: number, viewport: number, image: number) {
  const gap = viewport - image;
  return gap >= 0 ? gap / 2 : Math.max(gap, Math.min(0, offset));
}

export function attachPanorama(dialog: HTMLDialogElement, signal: AbortSignal) {
  const surface = dialog.querySelector<HTMLElement>('.surface')!;
  const pair = surface.querySelector<HTMLElement>('.pair')!;
  const photos = Array.from(pair.querySelectorAll('img'));
  const canvas = pair.querySelector('canvas')!;
  const output = dialog.querySelector('output')!;
  const minus = dialog.querySelector<HTMLButtonElement>('[data-action="out"]')!;
  const plus = dialog.querySelector<HTMLButtonElement>('[data-action="in"]')!;
  const pointers = new Map<number, Point>();
  let tap: Tap | null = null;
  let lastTap: Tap | null = null;
  let initialSide: number | undefined;
  let width = 0,
    height = 0,
    fit = 1,
    scale = 1,
    x = 0,
    y = 0;

  function center() {
    return { x: width / 2, y: height / 2 };
  }

  // Downscaling separate images can leave a dark subpixel line between them.
  // Draw at native resolution once, keeping the images underneath as fallback.
  function draw() {
    if (!dialog.open || canvas.width || photos.some((img) => !img.complete || !img.naturalWidth))
      return;
    const context = canvas.getContext('2d');
    if (!context) return;
    canvas.width = pair.offsetWidth;
    canvas.height = pair.offsetHeight;
    for (const photo of photos) context.drawImage(photo, photo.offsetLeft, 0);
  }
  for (const photo of photos) photo.addEventListener('load', draw, { signal });

  // Both halves share one transform. Keep the point under the cursor or the
  // midpoint of a pinch anchored as the fingers move apart and across the seam.
  function move(zoom: number, from = center(), to = from) {
    initialSide = undefined;
    const next = Math.max(fit, Math.min(maxZoom, zoom));
    x = bound(to.x - ((from.x - x) * next) / scale, width, pair.offsetWidth * next);
    y = bound(to.y - ((from.y - y) * next) / scale, height, pair.offsetHeight * next);
    scale = next;
    pair.style.transform = `translate3d(${x}px,${y}px,0) scale(${scale})`;
    surface.toggleAttribute('data-movable', scale > fit);
    output.value = `${Math.round(scale * 100)}%`;
    minus.disabled = scale <= fit;
    plus.disabled = scale >= maxZoom;
  }

  function layout(side = initialSide) {
    if (!dialog.open) return;
    const before = center();
    const wasFit = scale === fit;
    width = surface.clientWidth;
    height = surface.clientHeight;
    fit = Math.min(width / pair.offsetWidth, height / pair.offsetHeight, 1);
    if (side !== undefined) {
      // In portrait, start with the half the reader selected, then let them
      // pan horizontally without a page break. Wide windows show both halves.
      const photo = photos[side];
      const initial =
        width < height ? Math.min(width / photo.width, height / photo.height, 1) : fit;
      scale = 1;
      x = y = 0;
      move(initial, { x: photo.offsetLeft + photo.width / 2, y: photo.height / 2 }, center());
      initialSide = side;
    } else {
      move(wasFit ? fit : scale, before, center());
    }
  }

  const observer = new ResizeObserver(() => layout());
  observer.observe(surface);
  signal.addEventListener('abort', () => observer.disconnect(), { once: true });

  function run(action: string) {
    switch (action) {
      case 'in':
        move(scale * 1.5);
        break;
      case 'out':
        move(scale / 1.5);
        break;
      case 'fit':
        move(fit);
        break;
      case 'actual':
        move(1);
        break;
      case 'close':
        dialog.close();
        break;
    }
  }

  dialog.addEventListener(
    'click',
    (event) => {
      if (event.target === dialog) dialog.close();
      if (event.target instanceof Element) {
        const button = event.target.closest<HTMLButtonElement>('button[data-action]');
        if (button) run(button.dataset.action!);
      }
    },
    { signal },
  );

  dialog.addEventListener(
    'keydown',
    (event) => {
      if (event.ctrlKey || event.metaKey || event.altKey) return;
      const mid = center();
      switch (event.key) {
        case '+':
        case '=':
          run('in');
          break;
        case '-':
          run('out');
          break;
        case '0':
          run('fit');
          break;
        case '1':
          run('actual');
          break;
        case 'ArrowLeft':
          move(scale, mid, { ...mid, x: mid.x + 80 });
          break;
        case 'ArrowRight':
          move(scale, mid, { ...mid, x: mid.x - 80 });
          break;
        case 'ArrowUp':
          move(scale, mid, { ...mid, y: mid.y + 80 });
          break;
        case 'ArrowDown':
          move(scale, mid, { ...mid, y: mid.y - 80 });
          break;
        default:
          return;
      }
      event.preventDefault();
    },
    { signal },
  );

  function point(event: MouseEvent) {
    const rect = surface.getBoundingClientRect();
    return { x: event.clientX - rect.left, y: event.clientY - rect.top };
  }
  surface.addEventListener(
    'wheel',
    (event) => {
      event.preventDefault();
      const unit = event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? height : 1;
      move(scale * Math.exp(-event.deltaY * unit * (event.ctrlKey ? 0.01 : 0.002)), point(event));
    },
    { passive: false, signal },
  );

  function gesture() {
    const [a, b] = pointers.values();
    if (!b) return { at: a, span: 1 };
    return {
      at: { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 },
      span: Math.max(1, distance(a, b)),
    };
  }
  surface.addEventListener(
    'pointerdown',
    (event) => {
      if (event.button !== 0 || pointers.size >= 2) return;
      surface.setPointerCapture(event.pointerId);
      const at = point(event);
      pointers.set(event.pointerId, at);
      tap = pointers.size === 1 ? { ...at, time: event.timeStamp } : null;
      if (!tap) lastTap = null;
    },
    { signal },
  );
  surface.addEventListener(
    'pointermove',
    (event) => {
      if (!pointers.has(event.pointerId)) return;
      const before = gesture();
      const at = point(event);
      if (tap && distance(tap, at) > 6) tap = lastTap = null;
      pointers.set(event.pointerId, at);
      const after = gesture();
      move((scale * after.span) / before.span, before.at, after.at);
    },
    { signal },
  );

  function release(event: PointerEvent) {
    if (!pointers.delete(event.pointerId)) return;
    if (event.type === 'pointerup' && tap && event.timeStamp - tap.time < 350) {
      if (lastTap && tap.time - lastTap.time < 350 && distance(tap, lastTap) < 28) {
        move(scale >= 1 ? fit : 1, tap);
        lastTap = null;
      } else lastTap = tap;
    }
    tap = null;
  }
  surface.addEventListener('pointerup', release, { signal });
  surface.addEventListener('pointercancel', release, { signal });
  surface.addEventListener('lostpointercapture', release, { signal });
  dialog.addEventListener(
    'close',
    () => {
      pointers.clear();
      tap = lastTap = null;
      canvas.width = canvas.height = 0;
    },
    { signal },
  );

  return (side: number) => {
    dialog.showModal();
    for (const photo of photos) photo.loading = 'eager';
    draw();
    layout(side);
  };
}
