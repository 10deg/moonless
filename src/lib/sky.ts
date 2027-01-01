import catalog from '../data/hipparcos.bin?url&inline';
import faintUrl from '../data/hipparcos-faint.bin?url';
import connections from '../data/constellations.bin?url&inline';
import names from '../data/constellation-names.json';
import boundaryData from '../data/constellation-boundaries.dat?raw';
import { createSkyPointer } from './sky-pointer';
import { galacticView, milkyWayFrame } from './milky-way';
import MilkyWayWorker from './milky-way.worker?worker';
import { ranges, settings, starScale } from './sky-settings';
import {
  boundaryArcs,
  boundaryView,
  constellationAt,
  projectOutline,
  readBoundaries,
} from './constellations';
import {
  type Edge,
  type SkyCamera,
  frameStars,
  hoverFade,
  labelPosition,
  projectStars,
  randomDirection,
} from './stars';

// This module lives for one document, including Astro client navigations.
// Inline the small catalogue so the first frame never waits on a data request.
function decode(url: string) {
  const bytes = Uint8Array.from(atob(url.split(',')[1]), (c) => c.charCodeAt(0));
  return new DataView(bytes.buffer);
}
const starData = decode(catalog);
let faintData: DataView | undefined;
const lines = decode(connections);
const boundaries = readBoundaries(boundaryData, names);
const outlines = boundaryArcs(boundaries);
function randomSky() {
  const center = randomDirection();
  return {
    center,
    view: boundaryView(center),
    galaxy: galacticView(center),
    stars: projectStars(starData, center),
    faint: undefined as ReturnType<typeof projectStars> | undefined,
  };
}
let sky = randomSky();

function pageCamera() {
  if (document.documentElement.dataset.theme === 'rain') return;
  return document.querySelector<HTMLElement & { skyCamera?: SkyCamera }>('moonlit-water')
    ?.skyCamera;
}

// Generate optical profiles just once. All stars share the same spike orientation,
// as they would through the same aperture. Sizes below are in CSS pixels.
type Tint = [number, number, number];

function sprite(width: number, height: number, sample: (x: number, y: number) => Tint) {
  const image = document.createElement('canvas');
  image.width = width;
  image.height = height;
  const context = image.getContext('2d')!;
  const pixels = context.createImageData(width, height);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const rgb = sample(x + 0.5 - width / 2, y + 0.5 - height / 2);
      const peak = Math.min(1, Math.max(...rgb));
      if (peak < 1 / 510) continue;
      const index = 4 * (y * width + x);
      for (let c = 0; c < 3; c++) pixels.data[index + c] = (rgb[c] * 255) / peak;
      pixels.data[index + 3] = peak * 255;
    }
  }
  context.putImageData(pixels, 0, 0);
  return image;
}

function starlight(tint: Tint, bright: boolean) {
  const size = bright ? 128 : 24;
  return sprite(size, size, (u, v) => {
    const r2 = (u * u + v * v) / 4;
    const core = (bright ? 2.4 : 1.35) * Math.exp(-r2 / (bright ? 1.36 : 0.93));
    const halo = bright
      ? 0.33 / (1 + r2 * 0.26) + 0.042 * Math.exp(-r2 / 98)
      : 0.17 * Math.exp(-r2 / 6);
    const channel = (colour: number) => (bright ? core : colour * core) + colour * halo;
    return [channel(tint[0]), channel(tint[1]), channel(tint[2])];
  });
}

// Stretch only the long axis of each diffraction spike, leaving the star's
// core, halo and spike thickness independent of the length control.
const spikeAngle = Math.atan(0.075);
function spikeStrip(tint: Tint) {
  return sprite(128, 12, (u, v) => {
    const r = Math.abs(u) / 2;
    const arm = Math.exp(-((v / 2 / (0.41 + r * 0.007)) ** 2)) / (1 + (r / 5) ** 2);
    const channel = (colour: number, frequency: number) =>
      colour * arm * (0.67 + 0.16 * Math.cos(frequency * r));
    return [channel(tint[0], 1.44), channel(tint[1], 1.69), channel(tint[2], 1.92)];
  });
}

function streak(warm: boolean, softness: number) {
  const tint = warm ? [1, 0.87, 0.69] : [0.78, 0.86, 1];
  return sprite(20, 96, (x, y) => {
    // Integrate a soft highlight along the path of a falling drop. Out-of-focus
    // streaks have wider edges and a less concentrated specular highlight.
    const t = y / 48;
    const edge = Math.max(0, 1 - t ** 4);
    const shine = 0.52 + 0.48 * Math.exp(-(((t - 0.37) / 0.33) ** 2));
    const profile = Math.exp(-((x / softness) ** 2)) + 0.1 * Math.exp(-((x / (softness * 2)) ** 2));
    const light = edge * shine * profile;
    return [tint[0] * light, tint[1] * light, tint[2] * light];
  });
}

const random = (min: number, max: number) => min + Math.random() * (max - min);
const wrap = (n: number, size: number) => ((n % size) + size) % size;

export function createSky(
  canvas: HTMLCanvasElement,
  galaxy: HTMLCanvasElement,
  labels: HTMLElement,
) {
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  const colours: Tint[] = [
    [0.73, 0.85, 1],
    [0.95, 0.96, 1],
    [1, 0.83, 0.66],
  ];
  const stars = colours.map((tint) => ({
    faint: starlight(tint, false),
    bright: starlight(tint, true),
    strip: spikeStrip(tint),
  }));
  const trails = [2.1, 1.65, 3.2].map((blur) => [streak(false, blur), streak(true, blur)]);
  const motion = matchMedia('(prefers-reduced-motion: reduce)');
  let width = 0;
  let height = 0;
  let dpr = 1;
  let time = 0;
  let last = 0;
  let frame = 0;
  let suspended = false;
  const pointer = createSkyPointer(regionAt, highlight, (event) => {
    if (
      suspended ||
      document.hidden ||
      document.documentElement.dataset.theme === 'rain' ||
      (!settings.lines && !settings.labels)
    )
      return false;
    if (
      event.target instanceof Element &&
      event.target.closest(
        'a, button, input, select, textarea, label, summary, video, audio, [contenteditable], [popover], [role="button"]',
      )
    )
      return false;
    // A tap outside the open settings should only dismiss it.
    return (
      event.pointerType !== 'touch' ||
      !document.getElementById('sky-options')?.getClientRects().length
    );
  });
  const nameTemplate = labels.querySelector('template')!.content.firstElementChild!;
  const highlights = new Map<
    number,
    { phase: number; light: number; annotation?: ReturnType<typeof showAnnotation> }
  >();

  function clearHighlight() {
    pointer.reset();
    for (const { annotation } of highlights.values()) annotation?.label.remove();
    highlights.clear();
  }

  // A departing figure keeps its own name and position while the next one fades in.
  function updateHighlights(dt: number) {
    let fading = false;
    for (const [id, state] of highlights) {
      const active = id === pointer.selected;
      if (active && state.phase === 1) continue;
      const { phase, light } = hoverFade(state.phase, active, dt);
      if (!active && phase === 0) {
        state.annotation?.label.remove();
        highlights.delete(id);
        continue;
      }
      state.phase = phase;
      state.light = light;
      if (state.annotation) state.annotation.label.style.opacity = String(light);
      if (phase < 1) fading = true;
    }
    return fading;
  }

  let requestedFaint = false;
  async function loadFaintStars() {
    requestedFaint = true;
    try {
      const response = await fetch(faintUrl, { cache: 'force-cache' });
      if (!response.ok) return;
      const data = await response.arrayBuffer();
      if (data.byteLength !== 99013 * 7) return;
      faintData = new DataView(data);
      if (listeners.signal.aborted || !pageCamera()) return;
      field = makeStars();
      if (!suspended && !document.hidden) draw(0);
    } catch {
      // Offline visitors can still zoom into the built-in bright catalogue.
    }
  }

  function makeStars(camera = pageCamera()) {
    clearHighlight();
    const pointScale = starScale({ magnitude: settings.magnitude, starSize: ranges.starSize.max });
    const { visible, segments, focal } = frameStars(
      sky.stars,
      width,
      height,
      settings.magnitude,
      settings.lines ? lines : undefined,
      // Allow for both size sliders without reprojecting on every input event.
      ranges.spikeLength.max / 100,
      pointScale,
      camera,
    );
    if (camera) {
      if (faintData) {
        // Keep faint stars separate so constellation IDs retain their original
        // catalogue indices. The wide field never extends to a full focal length.
        sky.faint ??= projectStars(faintData, sky.center, 1);
        const extra = frameStars(
          sky.faint,
          width,
          height,
          settings.magnitude,
          undefined,
          1,
          pointScale,
          camera,
        );
        visible.push(...extra.visible);
      } else if (!requestedFaint) {
        void loadFaintStars();
      }
    }
    const paths = new Map<number, Path2D>();
    for (const { a, b, constellation } of segments) {
      let path = paths.get(constellation);
      if (!path) {
        path = new Path2D();
        paths.set(constellation, path);
      }
      path.moveTo(a.x, a.y);
      path.lineTo(b.x, b.y);
    }
    const points = visible.map((star) => ({
      ...star,
      image: stars[star.tint][star.bright ? 'bright' : 'faint'],
    }));
    return { points, segments, paths, focal, camera };
  }

  function makeDrop() {
    const depth = Math.random() ** 2;
    const bucket = depth < 0.18 ? 0 : depth < 0.78 ? 1 : 2;
    const speed = (310 + depth * 880) * random(0.8, 1.15);
    return {
      x: random(-12, width + 12),
      y: random(-30, height + 30),
      speed,
      length: speed * random(0.019, 0.035),
      width: (2.3 + depth * 3.9) * random(0.85, 1.22),
      brightness: random(0.16, 0.38) * [0.54, 1, 0.66][bucket],
      slope: random(0.155, 0.245),
      images: trails[bucket],
      phase: random(0, 2 * Math.PI),
    };
  }
  let field: ReturnType<typeof makeStars>;
  const drops: ReturnType<typeof makeDrop>[] = [];

  // A single static layer survives twinkling, slider changes and Astro navigation.
  let worker: Worker | undefined;
  let galaxyFocal = 0;
  function resetGalaxy() {
    worker?.terminate();
    worker = undefined;
    galaxy.width = 0;
    galaxyFocal = 0;
  }

  function syncGalaxy() {
    if (!settings.milkyWay || document.documentElement.dataset.theme === 'rain') {
      resetGalaxy();
      return;
    }
    if (galaxyFocal && field.focal !== galaxyFocal) resetGalaxy();
    if (worker || galaxy.width || document.hidden) return;
    const frame = milkyWayFrame(sky.galaxy, width, height, field.focal);
    if (!frame) return;
    let task: Worker;
    try {
      task = new MilkyWayWorker();
    } catch {
      // A blocked worker must not prevent the catalogue stars from drawing.
      return;
    }
    galaxyFocal = field.focal;
    worker = task;
    task.onerror = () => {
      if (worker === task) resetGalaxy();
    };
    task.onmessage = ({ data }) => {
      if (worker !== task) return;
      task.terminate();
      worker = undefined;
      if (!data) return;
      galaxy.width = frame.width;
      galaxy.height = frame.height;
      galaxy.getContext('2d')?.putImageData(new ImageData(data, frame.width, frame.height), 0, 0);
    };
    task.postMessage(frame);
  }

  function adjustRain() {
    const base = Math.round(Math.min(720, Math.max(90, (width * height) / 3050)));
    const count = Math.round((base * settings.density) / 100);
    while (drops.length < count) drops.push(makeDrop());
    drops.length = count;
  }

  function drawStars(context: CanvasRenderingContext2D) {
    if (settings.labels && highlights.size) {
      context.save();
      context.lineWidth = 0.85;
      context.lineCap = 'round';
      context.setLineDash([0.35, 4.65]);
      context.strokeStyle = 'rgba(166, 200, 255, 0.36)';
      for (const { light, annotation } of highlights.values()) {
        if (!annotation) continue;
        context.globalAlpha = light;
        context.stroke(annotation.outline);
      }
      // A fading neighbour may briefly cross the new text. Only the dotted
      // outlines have been drawn at this point, so stars and figures stay intact.
      for (const { annotation } of highlights.values()) {
        if (!annotation) continue;
        const { x, y, width, height } = annotation.box;
        context.clearRect(x - 5, y - 5, width + 10, height + 10);
      }
      context.restore();
    }
    if (settings.lines) {
      context.strokeStyle = 'rgba(166, 200, 255, 0.15)';
      context.lineWidth = 0.85;
      for (const [id, path] of field.paths) {
        const light = highlights.get(id)?.light;
        if (!light) {
          context.stroke(path);
          continue;
        }
        context.save();
        context.strokeStyle = `rgba(166, 200, 255, ${0.15 + 0.05 * light})`;
        context.shadowColor = `rgba(166, 200, 255, ${0.35 * light})`;
        context.shadowBlur = 4 * dpr;
        context.stroke(path);
        context.restore();
      }
    }
    const scale = starScale(settings);
    context.globalCompositeOperation = 'lighter';
    for (const star of field.points) {
      const phase = time * star.frequency + star.phase;
      const shimmer = settings.twinkle
        ? 0.86 + 0.11 * Math.sin(phase) + 0.06 * Math.sin(phase * 3.73 + star.phase)
        : 0.86;
      context.globalAlpha = star.brightness * shimmer;
      const side = star.size * scale;
      context.drawImage(star.image, star.x - side / 2, star.y - side / 2, side, side);
      if (star.bright && settings.spikeLength > 0) {
        const strip = stars[star.tint].strip;
        const length = star.size * (settings.spikeLength / 100);
        const thickness = star.size * (strip.height / strip.width);
        context.save();
        context.translate(star.x, star.y);
        context.rotate(spikeAngle);
        context.drawImage(strip, -length / 2, -thickness / 2, length, thickness);
        context.rotate(Math.PI / 2);
        context.drawImage(strip, -length / 2, -thickness / 2, length, thickness);
        context.restore();
      }
    }
    context.globalCompositeOperation = 'source-over';
  }

  function drawRain(context: CanvasRenderingContext2D, dt: number) {
    dt *= settings.speed / 100;
    const wind = 0.047 * Math.sin(time * 1.16) + 0.025 * Math.sin(time * 0.53);
    for (const drop of drops) {
      const length = drop.length * (settings.length / 100);
      // Longer trails should leave the viewport completely before wrapping.
      const marginY = Math.max(30, length / 2);
      const marginX = Math.max(12, length * 0.2);
      const angle = drop.slope + wind + 0.024 * Math.sin(time * 1.9 + drop.y / 190);
      drop.x = wrap(drop.x - dt * drop.speed * angle + marginX, width + 2 * marginX) - marginX;
      drop.y += dt * drop.speed;
      if (drop.y > height + marginY) {
        drop.y -= height + 2 * marginY;
        drop.x = random(-marginX, width + marginX);
      }
      // Rain catches the warm light in the upper right, fading further away.
      const light = Math.exp(-((drop.x / width - 0.86) ** 2 * 5 + (drop.y / height) ** 2 * 3));
      const glint = 0.76 + 0.24 * Math.sin(drop.phase + drop.y * 0.014);
      context.globalAlpha = drop.brightness * (0.78 + light) * glint;
      context.setTransform(dpr, 0, -angle * dpr, dpr, drop.x * dpr, drop.y * dpr);
      context.drawImage(
        drop.images[light > 0.4 ? 1 : 0],
        -drop.width / 2,
        -length / 2,
        drop.width,
        length,
      );
    }
  }

  const draw = (dt: number) => {
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, width, height);
    if (document.documentElement.dataset.theme === 'rain') drawRain(ctx, dt);
    else drawStars(ctx);
    ctx.globalAlpha = 1;
  };

  const tick = (now: number) => {
    const dt = Math.min((now - last) / 1000, 0.05);
    const raining = document.documentElement.dataset.theme === 'rain';
    // Twinkling needs fewer updates than falling water.
    if (dt >= (raining ? 0.015 : 0.032)) {
      last = now;
      time += dt;
      const fading = updateHighlights(dt);
      draw(dt);
      if (!raining && !settings.twinkle && !fading) {
        frame = 0;
        return;
      }
    }
    frame = requestAnimationFrame(tick);
  };

  const sync = () => {
    cancelAnimationFrame(frame);
    frame = 0;
    clearHighlight();
    // A page can opt out of the persistent sky while using a solid backdrop.
    suspended = !canvas.getClientRects().length;
    if (suspended) {
      resetGalaxy();
      return;
    }
    // Astro retains the sky while the poetry page itself comes and goes.
    if (field.camera !== pageCamera()) field = makeStars();
    canvas.toggleAttribute('data-constellations', settings.lines);
    syncGalaxy();
    if (document.hidden) return;
    draw(0);
    if (
      !motion.matches &&
      (settings.twinkle || document.documentElement.dataset.theme === 'rain')
    ) {
      last = performance.now();
      frame = requestAnimationFrame(tick);
    }
  };

  const reframe = () => {
    const camera = pageCamera();
    if (suspended || field.camera === camera) return;
    field = makeStars(camera);
    syncGalaxy();
    if (!document.hidden) draw(0);
  };

  const shuffle = () => {
    sky = randomSky();
    field = makeStars();
    resetGalaxy();
    syncGalaxy();
    draw(0);
  };

  let previous = settings;
  const applySettings = () => {
    if (
      settings.magnitude !== previous.magnitude ||
      settings.lines !== previous.lines ||
      settings.labels !== previous.labels
    ) {
      field = makeStars();
    }
    if (settings.density !== previous.density) adjustRain();
    if (settings.milkyWay !== previous.milkyWay) syncGalaxy();
    // A moving scene picks up slider changes on the next frame without restarting its clock.
    if (settings.twinkle !== previous.twinkle || settings.lines !== previous.lines) sync();
    else if (!frame && !document.hidden) draw(0);
    previous = settings;
  };

  const resize = () => {
    width = window.innerWidth;
    height = window.innerHeight;
    dpr = Math.min(2, window.devicePixelRatio || 1);
    canvas.width = Math.round(width * dpr);
    canvas.height = Math.round(height * dpr);
    drops.length = 0;
    field = makeStars();
    adjustRain();
    resetGalaxy();
    sync();
  };

  let resizeTimer = 0;
  const onResize = () => {
    clearTimeout(resizeTimer);
    resizeTimer = window.setTimeout(resize, 140);
  };
  function regionAt(x: number, y: number) {
    return constellationAt(
      boundaries,
      sky.view,
      (x - width / 2) / field.focal,
      (y - height / 2) / field.focal,
    );
  }
  function showAnnotation(id: number, x: number, y: number) {
    const outline = new Path2D();
    const edges: Edge[] = [];
    for (const path of projectOutline(outlines.get(id)!, sky.view)) {
      let previous;
      for (const point of path) {
        const next = {
          x: width / 2 + point.x * field.focal,
          y: height / 2 + point.y * field.focal,
        };
        if (previous) {
          edges.push({ a: previous, b: next });
          outline.lineTo(next.x, next.y);
        } else outline.moveTo(next.x, next.y);
        previous = next;
      }
    }
    const label = nameTemplate.cloneNode(true) as HTMLElement;
    label.querySelector('[lang="zh-CN"]')!.textContent = names[id].zh;
    label.querySelector('[lang="la"]')!.textContent = names[id].latin;
    label.style.opacity = '0';
    labels.append(label);
    // Only a side rail takes space away from the right of the star field.
    const header = document.querySelector('.site-header')?.getBoundingClientRect();
    const right = header && header.left > width / 2 ? header.left : width;
    const size = label.getBoundingClientRect();
    const position = labelPosition(
      field.segments,
      x,
      y,
      size.width,
      size.height,
      right,
      height,
      (px, py) => regionAt(px, py) === id,
      edges,
    );
    label.style.left = position.x + 'px';
    label.style.top = position.y + 'px';
    return { label, outline, box: { ...position, width: size.width, height: size.height } };
  }
  function highlight(id?: number, x = 0, y = 0) {
    if (document.hidden) return;
    if (id !== undefined && !highlights.has(id)) {
      highlights.set(id, {
        phase: 0,
        light: 0,
        annotation: settings.labels ? showAnnotation(id, x, y) : undefined,
      });
    }
    if (motion.matches) {
      updateHighlights(1);
      draw(0);
    } else if (!frame) {
      last = performance.now();
      frame = requestAnimationFrame(tick);
    }
  }
  // Observe native gestures without capturing pointers or blocking scrolling.
  const listeners = new AbortController();
  const options = { signal: listeners.signal, passive: true };
  window.addEventListener('pointerdown', pointer.down, options);
  window.addEventListener('pointermove', pointer.move, options);
  window.addEventListener('pointerup', pointer.up, options);
  window.addEventListener('pointercancel', pointer.clear, options);
  window.addEventListener('scroll', pointer.scroll, options);
  window.addEventListener('blur', pointer.clear, options);
  document.documentElement.addEventListener('pointerleave', pointer.leave, options);
  window.addEventListener('resize', onResize, options);
  window.addEventListener('themechange', sync, options);
  window.addEventListener('skyshuffle', shuffle, options);
  window.addEventListener('skyprojectionchange', reframe, options);
  window.addEventListener('skysettingschange', applySettings, options);
  document.addEventListener('visibilitychange', sync, options);
  motion.addEventListener('change', sync, options);
  resize();
  return {
    canvas,
    sync,
    dispose() {
      clearHighlight();
      resetGalaxy();
      cancelAnimationFrame(frame);
      clearTimeout(resizeTimer);
      listeners.abort();
    },
  };
}
