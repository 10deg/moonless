// One-time import of the faint-star component of NASA SVS Deep Star Maps 2020.
// curl -fLO https://assets.science.nasa.gov/content/dam/science/cds/svs/a000000/a004800/a004851/milkyway_2020_8k_gal.exr
// ffmpeg -i milkyway_2020_8k_gal.exr -vf crop=8192:1024:0:1536 -pix_fmt gbrpf32le -f rawvideo gaia.f32
// node scripts/build-milky-way.mjs gaia.f32
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

const width = 4096,
  height = 512;
const source = readFileSync(process.argv[2]);
const count = 4 * width * height;
if (source.length !== count * 3 * 4)
  throw new Error('Expected an 8192 × 1024 planar GBR float crop');
const flux = new Float32Array(source.buffer, source.byteOffset, count * 3);
const rgb = new Uint8ClampedArray(width * height * 3);

// Integrate in linear light before compressing the dynamic range. Wrap at
// the anticentre and keep the half-texel alignment of the survey.
const kernel = [1, 3, 3, 1];
for (let y = 0; y < height; y++) {
  for (let x = 0; x < width; x++) {
    let r = 0,
      g = 0,
      b = 0;
    for (let j = 0; j < 4; j++) {
      const row = Math.max(0, Math.min(height * 2 - 1, 2 * y + j - 1)) * width * 2;
      for (let i = 0; i < 4; i++) {
        const index = row + ((2 * x + i - 1 + width * 2) % (width * 2));
        const weight = (kernel[i] * kernel[j]) / 64;
        r += flux[index + 2 * count] * weight;
        g += flux[index] * weight;
        b += flux[index + count] * weight;
      }
    }
    // Remove the diffuse high-latitude floor. Preserve the measured reddening
    // in the bulge, with a cool white balance for dark-adapted viewing.
    const light = Math.max(0, 0.67 * g + 0.33 * b - 0.0038);
    const level = 84 * Math.log1p(light * 63);
    const warmth = Math.max(0, Math.min(1, Math.log((r + 0.002) / (b + 0.002)) - 0.16));
    const p = (y * width + x) * 3;
    rgb[p] = level * (0.69 + 0.38 * warmth);
    rgb[p + 1] = level * 0.87;
    rgb[p + 2] = level * (1.06 - 0.34 * warmth);
  }
}

await sharp(Buffer.from(rgb.buffer), { raw: { width, height, channels: 3 } })
  .webp({ quality: 73, effort: 6 })
  .toFile(fileURLToPath(new URL('../src/data/gaia.webp', import.meta.url)));
