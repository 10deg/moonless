// One-time import from ESA's Hipparcos Main Catalogue (I/239, 1997).
// curl -fLO https://vizier.cfa.harvard.edu/ftp/cats/I/239/hip_main.dat
// curl -fLO https://raw.githubusercontent.com/Stellarium/stellarium/v25.4/skycultures/modern/index.json
// node scripts/build-stars.mjs /path/to/hip_main.dat /path/to/index.json
import { readFileSync, writeFileSync } from 'node:fs';
import names from '../src/data/constellation-names.json' with { type: 'json' };

// H3 and H4 are available even for the bright entries without H8/H9.
// Their rounding error is well below the angular size of a screen pixel.
function angle(value) {
  const [units, minutes, seconds] = value.trim().split(/\s+/).map(Number);
  const sign = value.startsWith('-') ? -1 : 1;
  return sign * (Math.abs(units) + minutes / 60 + seconds / 3600);
}

const records = [];
const indices = new Map();
for (const line of readFileSync(process.argv[2], 'ascii').split('\n')) {
  if (!line.startsWith('H|')) continue;
  const fields = line.split('|');
  const magnitude = parseFloat(fields[5]); // H5, Johnson V
  if (!Number.isFinite(magnitude) || magnitude > 6.5) continue;
  const ra = angle(fields[3]); // hours
  const dec = angle(fields[4]); // degrees
  const bv = parseFloat(fields[37]); // H37, Johnson B−V
  if (!Number.isFinite(ra) || !Number.isFinite(dec)) throw new Error('Bad HIP ' + fields[1]);

  const star = Buffer.alloc(7);
  star.writeUInt16LE(Math.round((ra / 24) * 65536) % 65536, 0);
  star.writeInt16LE(Math.round((dec / 90) * 32767), 2);
  star.writeInt16LE(Math.round(magnitude * 100), 4);
  // Use the site's blue, neutral and amber sprites. Missing B−V stays neutral.
  star[6] = bv < 0.4 ? 0 : bv > 1.2 ? 2 : 1;
  indices.set(Number(fields[1]), records.length);
  records.push(star);
}

if (records.length !== 8874) throw new Error(`Expected 8874 stars, got ${records.length}`);

// Stellarium team's Modern line figures (CC BY-SA 4.0, see public/sky-credits.txt).
// Each pair retains its figure ID even if clipping splits it into separate paths.
const { constellations } = JSON.parse(readFileSync(process.argv[3], 'utf8'));
const segments = [];
// Pin the binary IDs to the name table, independent of the source file order.
const ids = new Map(names.map(({ code }, i) => [code, i]));
if (ids.size !== 88 || names.length !== 88) throw new Error('Expected 88 constellation names');
for (const { id: sourceId, lines } of constellations) {
  const code = sourceId.split(' ').at(-1);
  const id = ids.get(code);
  if (id === undefined) throw new Error('Unknown or repeated constellation ' + code);
  ids.delete(code);
  for (const line of lines) {
    for (let i = 1; i < line.length; i++) {
      const a = indices.get(line[i - 1]);
      const b = indices.get(line[i]);
      if (a === undefined || b === undefined) continue;
      const segment = Buffer.alloc(5);
      segment.writeUInt16LE(a, 0);
      segment.writeUInt16LE(b, 2);
      segment[4] = id;
      segments.push(segment);
    }
  }
}
if (ids.size) throw new Error('Missing constellations: ' + [...ids.keys()].join(', '));
if (segments.length !== 692) throw new Error(`Expected 692 segments, got ${segments.length}`);
writeFileSync(new URL('../src/data/hipparcos.bin', import.meta.url), Buffer.concat(records));
writeFileSync(new URL('../src/data/constellations.bin', import.meta.url), Buffer.concat(segments));
