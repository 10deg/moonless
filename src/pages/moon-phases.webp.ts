import sharp from 'sharp';
import { phases } from '../lib/blog-moon';

// One row of native 80px discs. Keep the SVGs as the source of truth for both hemispheres.
export async function GET() {
  const size = 80;
  const paths = ['north', 'south'].flatMap((side) =>
    phases.map((phase) => `public/moon-phases/${side}/${phase}.svg`),
  );
  const tiles = await Promise.all(
    paths.map(async (path, i) => ({
      input: await sharp(path).resize(size, size).png().toBuffer(),
      left: i * size,
      top: 0,
    })),
  );
  const strip = await sharp({
    create: { width: paths.length * size, height: size, channels: 4, background: 'transparent' },
  })
    .composite(tiles)
    .webp({ lossless: true })
    .toBuffer();
  return new Response(new Uint8Array(strip), { headers: { 'Content-Type': 'image/webp' } });
}
