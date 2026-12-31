// Build a standalone HTML preview and a drop-in script, both usable offline.
import { copyFile, mkdir, readFile, writeFile } from 'node:fs/promises';
import { resolve, join } from 'node:path';
import { bundleMoonlitWater } from './bundle.mjs';

const output = resolve(process.argv[2] ?? 'dist/moonlit-water');
if (output === import.meta.dirname) throw new Error('Choose a separate output directory.');
await mkdir(output, { recursive: true });
const js = await bundleMoonlitWater(import.meta.dirname);
const page = (await readFile(new URL('index.html', import.meta.url), 'utf8'))
  .replace('<script src="./strokes.js" defer></script>', '')
  .replace('<script src="./view.js" defer></script>', '')
  .replace(
    '<script src="./moonlit-water.js" defer></script>',
    () => '<script>\n' + js + '\n</script>',
  );
if (!page.includes('data:image/svg+xml')) throw new Error('Script was not embedded.');
await copyFile(new URL('moon.svg', import.meta.url), join(output, 'moon.svg'));
await writeFile(join(output, 'moonlit-water.js'), js);
await writeFile(join(output, 'moonlit-water.html'), page);
await writeFile(
  join(output, 'moonlit-water-relief.html'),
  page.replace('<moonlit-water aria-hidden', '<moonlit-water moon-style="relief" aria-hidden'),
);
