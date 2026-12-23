import gaia from '../data/gaia.webp?url';
import { type MilkyWayFrame, renderMilkyWay } from './milky-way';

// Only fetch and decode the survey for fields that intersect the Galactic band.
async function loadSurvey() {
  const response = await fetch(gaia, { cache: 'force-cache' });
  if (!response.ok) throw new Error('Could not load Gaia survey');
  const image = await createImageBitmap(await response.blob());
  const canvas = new OffscreenCanvas(image.width, image.height);
  const context = canvas.getContext('2d')!;
  context.drawImage(image, 0, 0);
  image.close();
  return context.getImageData(0, 0, canvas.width, canvas.height).data;
}

self.onmessage = async ({ data }: MessageEvent<MilkyWayFrame>) => {
  try {
    const pixels = renderMilkyWay(data, await loadSurvey());
    self.postMessage(pixels, { transfer: [pixels.buffer] });
  } catch (error) {
    console.warn('Milky Way unavailable', error);
    self.postMessage(null);
  }
};
