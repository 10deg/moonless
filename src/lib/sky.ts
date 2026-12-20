import catalog from '../data/hipparcos.bin?url&inline';
import connections from '../data/constellations.bin?url&inline';
import { settings } from './sky-settings';
import { frameStars, projectStars, randomDirection } from './stars';

// This module lives for one document, including Astro client navigations.
// Inline the small catalogue so the first frame never waits on a data request.
function decode(url: string) {
  const bytes = Uint8Array.from(atob(url.split(',')[1]), (c) => c.charCodeAt(0));
  return new DataView(bytes.buffer);
}
const starData = decode(catalog);
const lines = decode(connections);
let sky = projectStars(starData, randomDirection());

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

function starlight(tint: Tint, bright: boolean, spikes = true) {
  const size = bright ? 128 : 24;
  return sprite(size, size, (u, v) => {
    const x = (u + 0.075 * v) / 2;
    const y = (v - 0.075 * u) / 2;
    const r2 = x * x + y * y;
    const r = Math.sqrt(r2);
    const core = (bright ? 2.4 : 1.35) * Math.exp(-r2 / (bright ? 1.36 : 0.93));
    const halo = bright
      ? 0.33 / (1 + r2 * 0.26) + 0.042 * Math.exp(-r2 / 98)
      : 0.17 * Math.exp(-r2 / 6);
    if (!bright) return [tint[0] * (core + halo), tint[1] * (core + halo), tint[2] * (core + halo)];

    // Narrow diffraction arms with fading side lobes. Slight wavelength offsets
    // give the outer fringes a trace of colour while the core saturates white.
    const distance = Math.min(Math.abs(x), Math.abs(y));
    const arm = spikes ? Math.exp(-((distance / (0.41 + r * 0.007)) ** 2)) / (1 + (r / 5) ** 2) : 0;
    const channel = (colour: number, frequency: number) =>
      core + colour * (halo + arm * (0.67 + 0.16 * Math.cos(frequency * r)));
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

export function createSky(canvas: HTMLCanvasElement) {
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
    round: starlight(tint, true, false),
  }));
  const trails = [2.1, 1.65, 3.2].map((blur) => [streak(false, blur), streak(true, blur)]);
  const motion = matchMedia('(prefers-reduced-motion: reduce)');
  let width = 0;
  let height = 0;
  let dpr = 1;
  let time = 0;
  let last = 0;
  let frame = 0;

  function makeStars() {
    const { visible, segments } = frameStars(
      sky,
      width,
      height,
      settings.magnitude,
      settings.lines ? lines : undefined,
    );
    const path = new Path2D();
    for (const [a, b] of segments) {
      path.moveTo(a.x, a.y);
      path.lineTo(b.x, b.y);
    }
    const points = visible.map((star) => ({
      ...star,
      image: stars[star.tint][star.bright ? (settings.spikes ? 'bright' : 'round') : 'faint'],
    }));
    return { points, path };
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

  function adjustRain() {
    const base = Math.round(Math.min(720, Math.max(90, (width * height) / 3050)));
    const count = Math.round((base * settings.density) / 100);
    while (drops.length < count) drops.push(makeDrop());
    drops.length = count;
  }

  function drawStars(context: CanvasRenderingContext2D) {
    if (settings.lines) {
      context.strokeStyle = 'rgba(166, 200, 255, 0.28)';
      context.lineWidth = 0.85;
      context.stroke(field.path);
    }
    context.globalCompositeOperation = 'lighter';
    for (const star of field.points) {
      const phase = time * star.frequency + star.phase;
      const shimmer = settings.twinkle
        ? 0.86 + 0.08 * Math.sin(phase) + 0.045 * Math.sin(phase * 3.73 + star.phase)
        : 0.86;
      context.globalAlpha = star.brightness * shimmer;
      const side = star.size;
      context.drawImage(star.image, star.x - side / 2, star.y - side / 2, side, side);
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
      draw(dt);
    }
    frame = requestAnimationFrame(tick);
  };

  const sync = () => {
    cancelAnimationFrame(frame);
    frame = 0;
    canvas.toggleAttribute('data-constellations', settings.lines);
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

  const shuffle = () => {
    sky = projectStars(starData, randomDirection());
    field = makeStars();
    draw(0);
  };

  let previous = settings;
  const applySettings = () => {
    if (
      settings.magnitude !== previous.magnitude ||
      settings.lines !== previous.lines ||
      settings.spikes !== previous.spikes
    ) {
      field = makeStars();
    }
    if (settings.density !== previous.density) adjustRain();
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
    sync();
  };

  let resizeTimer = 0;
  const onResize = () => {
    clearTimeout(resizeTimer);
    resizeTimer = window.setTimeout(resize, 140);
  };
  const listeners = new AbortController();
  const options = { signal: listeners.signal };
  window.addEventListener('resize', onResize, options);
  window.addEventListener('themechange', sync, options);
  window.addEventListener('skyshuffle', shuffle, options);
  window.addEventListener('skysettingschange', applySettings, options);
  document.addEventListener('visibilitychange', sync, options);
  motion.addEventListener('change', sync, options);
  resize();
  return {
    canvas,
    sync,
    dispose() {
      cancelAnimationFrame(frame);
      clearTimeout(resizeTimer);
      listeners.abort();
    },
  };
}
