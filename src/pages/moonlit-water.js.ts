import { resolve } from 'node:path';
import { bundleMoonlitWater } from '../../design/moonlit-water/bundle.mjs';

// The archive shades the compact lunar terrain directly. SVGs remain in the menu.
export async function GET() {
  const script = await bundleMoonlitWater(resolve('design/moonlit-water'), {
    relief: false,
    phases: true,
  });
  return new Response(script, { headers: { 'Content-Type': 'text/javascript; charset=utf-8' } });
}
