import { readFile } from 'node:fs/promises';
import { join } from 'node:path';

// Keep the blog and the standalone preview on the same drawing code and inks.
export async function bundleMoonlitWater(directory, { relief = true, phases = false } = {}) {
  const read = (name, encoding = 'utf8') => readFile(join(directory, name), encoding);
  const modules = await Promise.all(
    ['strokes.js', 'view.js', 'moonlit-water.js'].map((name) => read(name)),
  );
  if (phases) {
    const views = JSON.parse(await read('phases.json'));
    const surface = JSON.parse(await read('surface.json'));
    modules.unshift(
      'const moonlitPhases = ' + JSON.stringify(views) + ';',
      'const moonlitTerrain = ' + JSON.stringify(surface) + ';',
      await read('contours.js'),
      await read('terminator.js'),
    );
  }
  let js = '(() => {\n' + modules.join('\n') + '})();\n';
  for (const asset of ['moon.svg', 'luna.webp', 'twilight.webp']) {
    const token = "new URL('" + asset + "', base)";
    if (!js.includes(token)) throw new Error('Asset reference missing for ' + asset);
    if ((!relief && asset === 'luna.webp') || (phases && asset === 'moon.svg')) {
      js = js.replace(token, 'null');
      continue;
    }
    const file = phases && asset === 'twilight.webp' ? 'horizon.webp' : asset;
    const data = await read(file, 'base64');
    const type = asset.endsWith('.svg') ? 'image/svg+xml' : 'image/webp';
    js = js.replace(token, "'data:" + type + ';base64,' + data + "'");
  }
  return '/*!\n' + (await read('CREDITS.txt')) + '\n*/\n' + js;
}
