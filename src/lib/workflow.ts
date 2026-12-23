import type { CollectionEntry } from 'astro:content';

export function compareWorks(a: CollectionEntry<'works'>, b: CollectionEntry<'works'>) {
  const orderA = a.data.order ?? Number.MAX_SAFE_INTEGER;
  const orderB = b.data.order ?? Number.MAX_SAFE_INTEGER;
  if (orderA !== orderB) return orderA - orderB;
  return b.data.publishDate.valueOf() - a.data.publishDate.valueOf() || a.id.localeCompare(b.id);
}

interface Project {
  id: string;
  parents: string[];
  peers?: string[];
}

// Keep the author's ordering within each level. A shared project occurs only
// once, immediately below its deepest parent, even if its parents are branches.
export function arrange<T extends Project>(projects: T[]): T[][] {
  const byId = new Map(projects.map((node) => [node.id, node]));
  const levels = new Map<string, number>();
  const visiting = new Set<string>();
  const rows: T[][] = [];

  function depth(node: T): number {
    const cached = levels.get(node.id);
    if (cached !== undefined) return cached;
    if (visiting.has(node.id)) {
      throw new Error(`Circular works connection: ${[...visiting, node.id].join(' → ')}`);
    }
    visiting.add(node.id);
    let level = 0;
    for (const id of node.parents) {
      const parent = byId.get(id);
      if (!parent) throw new Error(`Unknown parent "${id}" in work "${node.id}"`);
      level = Math.max(level, 1 + depth(parent));
    }
    visiting.delete(node.id);
    levels.set(node.id, level);
    return level;
  }

  for (const node of projects) (rows[depth(node)] ??= []).push(node);
  for (const node of projects) {
    for (const peer of node.peers ?? []) {
      if (!byId.has(peer)) throw new Error(`Unknown peer "${peer}" in work "${node.id}"`);
      if (peer === node.id || levels.get(peer) !== levels.get(node.id)) {
        throw new Error(`Peers must be distinct works on the same level: ${node.id}, ${peer}`);
      }
    }
  }
  return rows;
}

export interface Anchor {
  x: number;
  left: number;
  right: number;
  coverY: number;
  top: number;
  bottom: number;
  row: number;
  index: number;
}

// Turn from vertical to horizontal and back with two quarter circles.
function bend(x: number, target: number, y: number, radius: number) {
  const r = Math.min(radius, Math.abs(target - x) / 2);
  if (r === 0) return '';
  const dx = Math.sign(target - x) * r;
  const sweep = dx > 0 ? 0 : 1;
  return ` V${y - r} a${r},${r} 0 0 ${sweep} ${dx},${r} H${target - dx} a${r},${r} 0 0 ${1 - sweep} ${dx},${r}`;
}

// Coordinates are measured after wrapping. Route long connections in the
// reserved outside margin, never across a thumbnail or a caption.
export function connector(from: Anchor, to: Anchor, width: number): string {
  if (from.row > to.row) return connector(to, from, width);
  if (from.row === to.row) {
    const [a, b] = from.x < to.x ? [from, to] : [to, from];
    if (b.index - a.index > 1) {
      // Arch over any intervening work instead of drawing across its image.
      const y = a.top - 6;
      return `M${a.x},${y} C${a.x},${y - 26} ${b.x},${y - 26} ${b.x},${y}`;
    }
    const inset = Math.min(7, (b.left - a.right) / 5);
    return `M${a.right + inset},${a.coverY} L${b.left - inset},${b.coverY}`;
  }
  const x = from.x;
  const y = from.bottom + 5;
  const end = to.top - 5;
  const radius = Math.min(7, Math.max(0, (end - y) / 3));
  const start = `M${x},${y}`;
  if (to.row === from.row + 1) {
    if (Math.abs(x - to.x) < 0.5) return `${start} V${end}`;
    return `${start}${bend(x, to.x, (y + end) / 2, radius)} V${end}`;
  }
  const side = x + to.x < width ? 3 : width - 3;
  return `${start}${bend(x, side, y + 12, radius)}${bend(side, to.x, end - 12, radius)} V${end}`;
}
