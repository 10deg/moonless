import { resolve } from 'node:path';
import { bundleMoonlitWater } from '../../design/moonlit-water/bundle.mjs';

// Poems and Works share the compact lunar terrain and the same animated sea.
export async function GET() {
  const script = await bundleMoonlitWater(resolve('design/moonlit-water'), {
    relief: false,
    phases: true,
  });
  return new Response(script, { headers: { 'Content-Type': 'text/javascript; charset=utf-8' } });
}
