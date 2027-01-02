// <moonlit-water> • Tsukikage, LRO/LOLA & LROC WAC, Cerulea. See CREDITS.txt.
(() => {
  if (customElements.get('moonlit-water')) return;
  const base = document.currentScript?.src || document.baseURI;
  const artwork = new URL('moon.svg', base);
  const moon = new Image();
  const atlas = new Image();
  const relief = new URL('luna.webp', base);
  if (relief) moon.src = relief;
  atlas.src = new URL('twilight.webp', base);
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  // The SVG already has the observer's orientation. Rotate the centre of
  // light into that same frame for the scattered light and moving reflection.
  function lighting(view) {
    const roll = (view.roll * Math.PI) / 180;
    const [east, south] = view.light;
    const strength = view.illuminated < 0.01 ? 0 : Math.sqrt(view.illuminated / 0.71);
    return {
      roll,
      lightX: east * Math.cos(roll) - south * Math.sin(roll),
      lightY: east * Math.sin(roll) + south * Math.cos(roll),
      strength,
    };
  }

  // A single translucent wash shared by all instances. Long broken shapes
  // run into one another near the horizon, leaving the upper sky open.
  let wash;
  function makeWash() {
    const layer = document.createElement('canvas');
    const w = (layer.width = 896);
    const h = (layer.height = 384);
    const ctx = layer.getContext('2d');
    const field = ctx.createImageData(w, h);
    const pixels = field.data;
    let seed = 1923;
    const grid = Float32Array.from({ length: 65536 }, () => {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
      return seed / 2147483648 - 1;
    });
    function noise(x, y) {
      const i = Math.floor(x);
      const j = Math.floor(y);
      const k = (i + j * 256) & 65535;
      const dx = x - i;
      const dy = y - j;
      const a = grid[k] * (1 - dx) + grid[(k + 1) & 65535] * dx;
      const b = grid[(k + 256) & 65535] * (1 - dx) + grid[(k + 257) & 65535] * dx;
      return a + (b - a) * dy;
    }
    for (let j = 0; j < h; j++) {
      const v = j / h;
      const blush = Math.max(0, (v - 0.62) / 0.38) ** 1.5;
      for (let i = 0; i < w; i++) {
        const u = i / w;
        const grain = noise(i, j);
        const drift = noise(u * 5, v * 7) + 0.45 * noise(u * 14, v * 23);
        const y = v + 0.034 * drift + 0.007 * noise(u * 45, v * 89);
        const high = Math.max(0, 1 - Math.abs(y - 0.42 - u * 0.37) * 11) * (1 - u);
        const low = Math.max(0, 1 - Math.abs(y - 0.86 + u * 0.19) * 13) * u;
        const bank = Math.max(0, 1 - Math.abs(y - 0.87) * 9);
        const ink =
          0.47 +
          0.45 * noise(u * 8, y * 30) +
          0.23 * noise(u * 26, y * 83) +
          0.14 * noise(u * 79, y * 198) +
          0.08 * grain;
        const mist = (high + low + 0.54 * bank) * Math.max(0, ink);
        const k = (j * w + i) * 4;
        pixels[k] = 139 + 90 * blush;
        pixels[k + 1] = 152 + 49 * blush;
        pixels[k + 2] = 185 + 10 * blush;
        pixels[k + 3] = 10 + 27 * v + 34 * blush + 58 * mist + 2 * grain;
      }
    }
    ctx.putImageData(field, 0, 0);
    return layer;
  }

  function paintSky(canvas, scene, field) {
    const { width, height, x, y, radius, painted, roll } = scene;
    const ctx = canvas.getContext('2d', { alpha: false });
    const ratio = field
      ? Math.min(2, 896 / width, 384 / height)
      : Math.min(devicePixelRatio, 2.5, Math.sqrt(6000000 / (width * height)));
    const w = Math.round(width * ratio),
      h = Math.round(height * ratio);
    if (canvas.width !== w || canvas.height !== h) {
      canvas.width = w;
      canvas.height = h;
    }
    ctx.setTransform(w / width, 0, 0, h / height, 0, 0);
    const index = field ? field.index : scene.night * 6;
    const night = field ? index / 14 : scene.night;
    const slice = atlas.naturalHeight / (field ? 15 : 7);
    function layer(k, weight) {
      ctx.globalAlpha = weight;
      if (field) {
        // Sample through the centres of the first/last texels. One column
        // per degree, 4° from the horizon to the top of each exposure.
        const sx = atlas.naturalWidth / 2 + field.offset;
        const sh = ((slice - 1) * field.elevation) / 4;
        ctx.drawImage(atlas, sx, (k + 1) * slice - 0.5 - sh, field.span, sh, 0, 0, width, height);
      } else {
        ctx.drawImage(atlas, 0, k * slice + 1, atlas.naturalWidth, slice - 2, 0, 0, width, height);
      }
    }
    if (atlas.naturalHeight) {
      layer(Math.floor(index), 1);
      if (index % 1) layer(Math.ceil(index), index % 1);
    } else {
      const backup = ctx.createLinearGradient(0, 0, 0, height);
      backup.addColorStop(0, '#09152b');
      backup.addColorStop(1, '#425e72');
      ctx.fillStyle = backup;
      ctx.fillRect(0, 0, width, height);
    }
    ctx.globalAlpha = 1;
    if (field && field.side) {
      // Bring out the small difference in radiance across this narrow field.
      // Fade to navy away from the Sun while leaving the sunward sky intact.
      const reach = Math.sign(field.side) * scene.focal * Math.tan(Math.PI / 180);
      const shade = ctx.createLinearGradient(x - reach, 0, x + reach, 0);
      const depth = Math.min(0.78, Math.abs(field.side) * 2.55);
      shade.addColorStop(0, `rgba(5,17,33,${depth})`);
      shade.addColorStop(0.5, `rgba(5,17,33,${depth * 0.44})`);
      shade.addColorStop(1, 'rgba(5,17,33,0)');
      ctx.fillStyle = shade;
      ctx.fillRect(0, 0, width, height);
    } else if (!field) {
      const shade = ctx.createLinearGradient(0, 0, width, 0);
      shade.addColorStop(0, 'rgba(2,17,31,' + (0.54 - night * 0.2) + ')');
      shade.addColorStop(0.46, 'rgba(3,19,33,.135)');
      shade.addColorStop(0.66, 'rgba(3,19,33,.08)');
      shade.addColorStop(0.8, 'rgba(3,19,33,.115)');
      shade.addColorStop(1, 'rgba(3,14,27,.25)');
      ctx.fillStyle = shade;
      ctx.fillRect(0, 0, width, height);
    }

    // Crop on narrow screens to keep the wisps horizontal.
    wash ??= makeWash();
    const span = Math.max(width, height * 1.72);
    ctx.globalAlpha = field ? 0.57 - 0.29 * night : 1 - 0.68 * night ** 4;
    ctx.drawImage(wash, (width - span) / 2, 0, span, height);
    ctx.globalAlpha = 1;

    if (!painted && moon.naturalWidth) {
      const half = radius / moonlitView.fraction;
      ctx.save();
      ctx.globalCompositeOperation = 'screen';
      ctx.translate(x, y);
      ctx.rotate(roll);
      ctx.globalAlpha = 0.93 + night * 0.07;
      ctx.drawImage(moon, -half, -half, 2 * half, 2 * half);
      ctx.restore();
    }
  }

  class MoonlitWater extends HTMLElement {
    static observedAttributes = [
      'dusk',
      'horizon',
      'moon-x',
      'moon-y',
      'moon-size',
      'moon-style',
      'moon-view',
      'speed',
    ];

    constructor() {
      super();
      const root = this.attachShadow({ mode: 'open' });
      root.innerHTML = `<style>
        :host {
          position:absolute; inset:0; z-index:-1; display:block; overflow:hidden;
          background:var(--moon-edge, #05070f); pointer-events:none; user-select:none;
        }
        canvas {position:absolute; width:100%; left:0; display:block;}
        .glow, .disc { position:absolute; aspect-ratio:1; }
        .glow {
          mix-blend-mode:screen;
          background:radial-gradient(circle closest-side, #fff7e946, #fff3dc22 19%,
            #ece7df11 38%, #cdcfe907 65%, #cad3ed00);
        }
        .disc { opacity:.94; }
        .disc > img {
          mask-image: radial-gradient(circle closest-side, black 96%, #000e 99%, #0009 100%, transparent 102%);
        }
        .disc > * {position:absolute; inset:0; width:100%; height:100%;}
        .sky { top:0; background:linear-gradient(#05070f,#23425d); }
        .water { bottom:0; background:#10283a; }
        :host::after {
          content:''; position:absolute; inset:0;
          --fade:linear-gradient(to bottom, #000, #000a 7%, #0004 15%, #0001 22%,
            transparent 27%, transparent 82%, #0001 89%, #0004 94%, #000b 98%, #000);
          background:var(--moon-edge, #05070f);
          -webkit-mask-image:var(--fade); mask-image:var(--fade);
        }
      </style>
      <canvas class="sky" aria-hidden="true"></canvas>
      <div class="glow"></div>
      <div class="disc" hidden><slot></slot></div>
      <canvas class="water" aria-hidden="true"></canvas>`;
      this.sky = root.querySelector('.sky');
      this.water = root.querySelector('.water');
      this.glow = root.querySelector('.glow');
      this.disc = root.querySelector('.disc');
      if (typeof moonlitTerrain !== 'undefined') {
        const canvas = document.createElement('canvas');
        canvas.setAttribute('aria-hidden', 'true');
        this.disc.prepend(canvas);
        this.surface = makeLunarSurface(canvas, moonlitTerrain);
      } else {
        this.image = new Image();
        this.image.alt = '';
        this.image.src = artwork;
        this.disc.prepend(this.image);
        this.lighting = lighting(moonlitView);
      }
      this.visible = false;
      this.time = 0;
      this.sync = this.sync.bind(this);
      this.tick = this.tick.bind(this);
      this.size = new ResizeObserver(() => this.render());
      this.visibility = new IntersectionObserver((entries) => {
        this.visible = entries[entries.length - 1].isIntersecting;
        this.sync();
      });
    }

    connectedCallback() {
      this.size.observe(this);
      this.visibility.observe(this);
      document.addEventListener('visibilitychange', this.sync);
      reduced.addEventListener('change', this.sync);
      this.loadView();
    }

    disconnectedCallback() {
      this.visible = false;
      this.sync();
      this.visibility.disconnect();
      this.size.disconnect();
      document.removeEventListener('visibilitychange', this.sync);
      reduced.removeEventListener('change', this.sync);
    }

    attributeChangedCallback(name, previous, next) {
      if (!this.isConnected || previous === next) return;
      if (name === 'moon-view') this.loadView();
      else this.render();
    }

    async loadView() {
      if (!this.ready) {
        await Promise.allSettled([atlas.decode(), this.image?.decode(), relief && moon.decode()]);
        if (!this.isConnected || this.ready) return;
        this.ready = true;
      }
      if (this.surface) {
        const key = this.getAttribute('moon-view');
        const view = Object.hasOwn(moonlitPhases, key)
          ? moonlitPhases[key]
          : moonlitPhases['south/waxing-gibbous'];
        const target = this.surface.pose(view);
        if (this.tide && this.canAnimate() && !this.disc.hidden) {
          // Retarget the current Sun and camera, even partway through a turn.
          this.motion = this.surface.travel(this.pose, target, performance.now());
          this.sync();
          return;
        }
        this.motion = null;
        this.pose = target;
        this.lighting = this.surface.draw(target);
      }
      this.render();
    }

    // The persistent sky can also read the current camera when it connects
    // after this component. No sky override survives leaving the poetry page.
    updateSky() {
      if (!this.surface) return;
      const focal = this.surface.matchingFocal(this.radius);
      if (this.skyCamera?.focal === focal) return;
      this.skyCamera = { focal };
      this.dispatchEvent(new Event('skyprojectionchange', { bubbles: true }));
    }

    advance(now) {
      this.pose = this.motion.at(now);
      if (now >= this.motion.end) this.motion = null;
      this.lighting = this.surface.draw(this.pose);
      this.placeMoon();
    }

    placeMoon() {
      const { lightX, lightY, strength } = this.lighting;
      const vertical = this.pose?.verticalScale ?? 1;
      // Keep the star camera at mean distance. Scale the disc, halo and
      // reflection together as the topocentric angular diameter changes.
      const scale = this.pose?.scale ?? 1;
      const r = this.radius * scale;
      this.glow.style.transform = `translate(${lightX * r}px, ${lightY * r * vertical}px) scale(${scale})`;
      this.glow.style.opacity = String(Math.min(1, strength));
      if (!this.scene) return;
      const { height, radius, focal } = this.scene;
      const y =
        this.scene.y ?? Math.max(radius, height - focal * Math.tan(this.pose.apparentAltitude));
      this.glow.style.top = y - 3.7 * radius + 'px';
      this.disc.style.top = y - radius + 'px';
      this.disc.style.transform = `scale(${scale}, ${scale * vertical})`;
      const field = this.surface?.horizonWindow(this.scene, this.lighting);
      // The last atlas slice has no solar contribution in any direction.
      if (field?.index === 14 && this.scene.dark) return;
      this.scene.dark = field?.index === 14;
      paintSky(this.sky, this.scene, field);
    }

    drawWater() {
      this.tide.draw(this.time, this.lighting, this.radius * (this.pose?.scale ?? 1));
    }

    number(name, fallback, low = 0, high = 1) {
      // Layout can be adjusted at CSS breakpoints. Explicit attributes take priority.
      let value = this.getAttribute(name);
      if (value === null && name.startsWith('moon-')) {
        value = getComputedStyle(this).getPropertyValue('--' + name);
      }
      const v = parseFloat(value);
      if (!Number.isFinite(v) && fallback === null) return null;
      return Math.min(high, Math.max(low, Number.isFinite(v) ? v : fallback));
    }

    render() {
      if (!this.isConnected || !this.ready) return;
      const width = this.clientWidth,
        total = this.clientHeight;
      if (!width || !total) return;
      const height = Math.round(total * this.number('horizon', 0.72, 0.4, 0.9));
      const radius = Math.max(
        1,
        Math.min(
          (Math.min(width, total) * this.number('moon-size', width < total ? 0.26 : 0.21)) / 2,
          height / 2,
        ),
      );
      const x =
        width *
        this.number('moon-x', width < total ? 0.64 : 0.715, radius / width, 1 - radius / width);
      const y = this.number(
        'moon-y',
        this.surface ? null : (height / total) * 0.57,
        radius / total,
        (height - radius) / total,
      );
      const night = this.number('dusk', 0.63);
      this.speed = this.number('speed', 0.5, 0, 3);
      this.sky.style.height = height + 'px';
      this.water.style.height = 'calc(100% - ' + height + 'px)';
      this.radius = radius;
      this.updateSky();
      this.scene = {
        roll: this.lighting.roll,
        focal: this.skyCamera?.focal,
        width,
        height,
        x,
        y: y === null ? null : y * total,
        radius,
        night,
        painted:
          (this.surface || this.image.naturalWidth > 0) &&
          (this.getAttribute('moon-style') !== 'relief' || !moon.naturalWidth),
      };
      this.glow.style.width = 7.4 * radius + 'px';
      this.glow.style.left = x - 3.7 * radius + 'px';
      this.placeMoon();
      this.disc.hidden = !this.scene.painted;
      if (this.scene.painted) {
        this.disc.style.width = 2 * radius + 'px';
        this.disc.style.left = x - radius + 'px';
      }
      this.tide ??= makeTide(this.water, this.surface && this.sky);
      this.tide.resize(this.scene);
      this.drawWater();
      this.sync();
    }

    canAnimate() {
      return this.visible && this.isConnected && !reduced.matches && !document.hidden;
    }

    sync() {
      if (!this.tide) return;
      if (this.canAnimate() && (this.speed || this.motion)) {
        this.frame ??= requestAnimationFrame(this.tick);
      } else {
        cancelAnimationFrame(this.frame);
        this.frame = null;
        this.previous = 0;
        if (this.motion) {
          this.advance(this.motion.end);
          this.drawWater();
        }
      }
    }

    tick(now) {
      this.frame = null;
      // Keep the waves' clock running through a change of light.
      const fps = this.motion ? 60 : 30;
      if (!this.previous || now - this.previous >= 1000 / fps - 1) {
        if (this.previous) this.time += this.speed * Math.min((now - this.previous) / 1000, 0.08);
        this.previous = now;
        if (this.motion) this.advance(now);
        this.drawWater();
      }
      this.sync();
    }
  }

  // The original 820 × 724 cover has a 202 pt strip of water. Fit the
  // blue strokes to the page and the narrower band of glints to the moon.
  function makeTide(canvas, sky) {
    const ctx = canvas.getContext('2d', { alpha: false });
    let w, h, pen, strokes, background, moonX;
    function resize({ width, x, night }) {
      w = width;
      moonX = x;
      h = canvas.getBoundingClientRect().height;
      const ratio = Math.min(2.5, devicePixelRatio, Math.sqrt(2100000 / (w * h)));
      canvas.width = Math.round(w * ratio);
      canvas.height = Math.round(h * ratio);
      ctx.setTransform(canvas.width / w, 0, 0, canvas.height / h, 0, 0);
      pen = Math.min(1.85, Math.max(1.04, Math.sqrt((w * h) / (820 * 202))));
      strokes = [];
      const scale = w / 820;
      // Only count the source marks so the moon's glints keep their phase.
      let index = 0;
      function layout(lines, reflection) {
        for (const [mid, depth, len, width, rise, colour] of lines) {
          const stroke = {
            reflection,
            x: reflection ? mid - 630 : mid * scale,
            y: (depth * h) / 202,
            half: (len / 2) * (reflection ? 1 : Math.max(0.72, Math.min(2.25, scale))),
            // Fine highlights need a little extra coverage on low-DPI screens.
            thickness: width * pen * (colour >= 4 ? 1.2 + 0.2 / ratio : 1.05),
            tilt: (rise * pen) / 2,
            ink: moonlitStrokes.colours[colour],
            glint: colour >= 4,
            phase: index * 2.39996,
            rate: 1.15 + ((index * 17) % 41) / 25,
            drift: (0.9 + depth * 0.007) * pen,
          };
          strokes.push(stroke);
          index++;

          // The cover leaves the lower left blank. On narrow screens the sea
          // spans the page below the poem. Stagger marks from the other side
          // by depth, under the reflection, without mirroring their motion.
          if (!reflection && w <= 700 && depth >= 80) {
            const left = mid - 410 - depth / 2;
            if (left >= 0 && left < Math.min(300, depth * 3)) {
              strokes.push({ ...stroke, x: left * scale, phase: -stroke.phase });
            }
          }
        }
      }
      layout(moonlitStrokes.water, false);
      layout(moonlitStrokes.reflection, true);
      // Carry a trace of the sky colour into the top of the water.
      const t = 0.63 - night;
      background = ctx.createLinearGradient(0, 0, 0, h);
      background.addColorStop(0, `rgb(${32 + t * 19} ${50 + t * 24} ${69 + t * 33})`);
      background.addColorStop(1, `rgb(${16 + t * 19} ${34 + t * 24} ${51 + t * 33})`);
    }
    function draw(time, { lightX, strength }, moonRadius) {
      // Slide and widen a single band of glints, keeping each stroke's
      // phase, depth and drift intact while its light source changes.
      const center = moonX + moonRadius * lightX;
      const spread = Math.max(0.58, moonRadius / 144) * (0.6 + 0.4 * strength);
      const lengthScale = Math.max(0.72, Math.min(2.25, spread));
      ctx.globalAlpha = 1;
      ctx.fillStyle = background;
      ctx.fillRect(0, 0, w, h);
      if (sky) {
        // Mirror the local sky colour underneath the original pen strokes.
        ctx.save();
        ctx.scale(1, -1);
        ctx.globalAlpha = 0.42;
        ctx.drawImage(sky, 0, -h, w, h);
        ctx.restore();
      }
      ctx.fillStyle = '#aea99f';
      ctx.fillRect(0, 0, w, 0.55 * pen);
      for (const p of strokes) {
        // Each mark remains a single pen stroke, anchored at the same depth.
        if (p.reflection && !strength) continue;
        const mid = p.reflection ? center + p.x * spread : p.x;
        const phase = p.phase + time * p.rate;
        const wave = Math.sin(0.045 * p.y + 0.007 * mid - 1.65 * time);
        const shimmer = Math.sin(phase + wave * 0.55);
        const x = mid + p.drift * (wave * 1.9 + Math.cos(phase));
        const half =
          p.half * (p.reflection ? lengthScale : 1) * (1 + shimmer * (p.glint ? 0.28 : 0.14));
        ctx.globalAlpha = p.glint
          ? Math.min(1, strength * (0.78 + 0.22 * shimmer))
          : 0.9 + 0.1 * shimmer;
        ctx.strokeStyle = p.ink;
        ctx.lineWidth = p.thickness;
        ctx.beginPath();
        ctx.moveTo(x - half, p.y - p.tilt);
        ctx.lineTo(x + half, p.y + p.tilt);
        ctx.stroke();
      }
    }
    return { resize, draw };
  }

  customElements.define('moonlit-water', MoonlitWater);
})();
