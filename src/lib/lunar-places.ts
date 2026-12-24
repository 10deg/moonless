import index from '../data/lunar-places.json';

interface Place {
  lon: number;
  lat: number;
  zoom: number;
  iau?: string;
  zh: string;
}

const targets: Record<string, string[]> = index.targets;
const places: Record<string, Place> = index.places;

// An integration preview can point at a locally built LunarMap Pages site.
const mapURL = import.meta.env.PUBLIC_LUNARMAP_URL || 'https://10deg.github.io/LunarMap_sta/';
function mapLink(
  lon: number,
  lat: number,
  zoom: number,
  name: string,
  iau?: string,
  libration = false,
) {
  const url = new URL(mapURL);
  const target = iau ? ['feature', iau] : ['point', encodeURIComponent(name)];
  const far = libration && Math.abs(lon) > 90;
  const center = far ? lon : Math.max(-90, Math.min(90, lon));
  url.hash = [
    center,
    lat,
    zoom,
    1,
    far ? 'orthoFar' : 'ortho',
    2 ** (zoom - 1),
    far ? 'far' : 'near',
    ...target,
  ].join(',');
  return url.href;
}

const markers: Record<string, { lon: number; lat: number }> = index.markers;
export function eventPoints(title: string) {
  const names = title.startsWith('Lunar X/V')
    ? title
        .slice(6)
        .split('/')
        .map((letter) => 'Lunar ' + letter)
    : [title];
  return names.map((name) => {
    const { lon, lat } = markers[name];
    return { name, zh: '光影指示点 · ' + lon + '°, ' + lat + '°', url: mapLink(lon, lat, 7, name) };
  });
}

export function locations(title: string, category: string) {
  return (targets[title] ?? []).map((name) => {
    const place = places[name];
    return {
      name,
      zh: place.zh,
      url: mapLink(place.lon, place.lat, place.zoom, name, place.iau, category === '极端天平动'),
    };
  });
}
