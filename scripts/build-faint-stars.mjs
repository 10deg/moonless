// VizieR I/239/hip_main TSV, ICRS at J1991.25, as in build-stars.mjs.
// node scripts/build-faint-stars.mjs ../starmap/data/allsky/hip.tsv.gz
import { readFileSync, writeFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';

const lines = gunzipSync(readFileSync(process.argv[2])).toString('ascii').split('\n');
const header = lines.find((line) => line.startsWith('HIP\t')).split('\t');
const columns = ['RAICRS', 'DEICRS', 'Vmag', 'B-V'].map((name) => header.indexOf(name));
if (columns.includes(-1)) throw new Error('Incomplete Hipparcos columns');

const records = [];
for (const line of lines) {
  if (!/^\s*\d+\t/.test(line)) continue;
  const fields = line.split('\t');
  const [ra, dec, magnitude, bv] = columns.map((column) => parseFloat(fields[column]));
  if (!(magnitude > 6.5 && magnitude <= 10 && Number.isFinite(ra) && Number.isFinite(dec)))
    continue;
  const star = Buffer.alloc(7);
  star.writeUInt16LE(Math.round((ra / 360) * 65536) % 65536, 0);
  star.writeInt16LE(Math.round((dec / 90) * 32767), 2);
  star.writeInt16LE(Math.round(magnitude * 100), 4);
  star[6] = bv < 0.4 ? 0 : bv > 1.2 ? 2 : 1;
  records.push(star);
}
if (records.length !== 99013) throw new Error(`Expected 99013 stars, got ${records.length}`);
writeFileSync(new URL('../src/data/hipparcos-faint.bin', import.meta.url), Buffer.concat(records));
