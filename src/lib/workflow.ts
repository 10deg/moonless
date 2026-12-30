import type { CollectionEntry } from 'astro:content';

export function compareWorks(a: CollectionEntry<'works'>, b: CollectionEntry<'works'>) {
  const orderA = a.data.order ?? Number.MAX_SAFE_INTEGER;
  const orderB = b.data.order ?? Number.MAX_SAFE_INTEGER;
  if (orderA !== orderB) return orderA - orderB;
  return b.data.publishDate.valueOf() - a.data.publishDate.valueOf() || a.id.localeCompare(b.id);
}

// Single actions stay with their project so they don't displace a branch.
// Link collections get their own node in the same order as their parents.
export function workNodes(entries: CollectionEntry<'works'>[]) {
  const drafts = new Set(entries.filter(({ data }) => data.draft).map(({ id }) => id));
  const visible = (ids: string[]) => [...new Set(ids)].filter((id) => !drafts.has(id));
  const works = entries.filter(({ data }) => !data.draft).sort(compareWorks);
  return works.flatMap((entry) => {
    const { link, linkLabel, linkPreview, linkStyle, additionalLinks } = entry.data;
    const links =
      link && linkLabel
        ? [{ href: link, label: linkLabel, preview: linkPreview }, ...additionalLinks]
        : [];
    const group = links.length > 1 || (links.length === 1 && linkStyle === 'calendar');
    const project = {
      id: entry.id,
      entry,
      relation: entry.data.relation,
      parents: visible(entry.data.parents),
      peers: visible(entry.data.peers),
      links: group ? [] : links,
      isPage: false,
    };
    if (!group) return [project];
    return [
      project,
      {
        id: `${entry.id}:page`,
        entry,
        relation: 'derived' as const,
        parents: [entry.id],
        peers: [],
        links,
        isPage: true,
      },
    ];
  });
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
      const other = byId.get(peer);
      if (!other) throw new Error(`Unknown peer "${peer}" in work "${node.id}"`);
      if (peer === node.id || node.parents.includes(peer) || other.parents.includes(node.id)) {
        throw new Error(`A peer must be a distinct, non-parent work: ${node.id}, ${peer}`);
      }
      if (Math.abs(depth(other) - depth(node)) > 1) {
        throw new Error(`Peers must be on the same or adjacent levels: ${node.id}, ${peer}`);
      }
    }
  }
  return rows;
}

// When only one side of a fork continues, the opposite column is free for
// the published links above it. Stop spanning at the next full row.
export function branchLayout(rows: Project[][]) {
  type Placement = { side: 'left' | 'right'; span: number };
  const layout = new Map<string, Placement>();
  let left: Placement | undefined;
  let right: Placement | undefined;
  for (const row of rows) {
    if (row.length === 2) {
      left = { side: 'left', span: 1 };
      right = { side: 'right', span: 1 };
      layout.set(row[0].id, left);
      layout.set(row[1].id, right);
      continue;
    }
    const parent =
      row.length === 1 && row[0].parents.length === 1 ? layout.get(row[0].parents[0]) : undefined;
    if (parent === left && left && right) {
      left = { side: 'left', span: 1 };
      right.span++;
      layout.set(row[0].id, left);
    } else if (parent === right && left && right) {
      right = { side: 'right', span: 1 };
      left.span++;
      layout.set(row[0].id, right);
    } else {
      left = right = undefined;
    }
  }
  return layout;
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
  compact?: boolean;
  side?: string;
  actionTop?: number;
}

// A single web link can be above, below or beside the project. Always draw
// from the project to the button, even when the arrow points upwards.
export function actionConnector(project: Anchor, button: Pick<Anchor, 'top' | 'bottom' | 'left'>) {
  if (button.bottom <= project.top) {
    return `M${project.x},${project.top - 4} V${button.bottom + 4}`;
  }
  if (button.top >= project.bottom) {
    return `M${project.x},${project.bottom + 4} V${button.top - 4}`;
  }
  return `M${project.right + 5},${project.coverY} H${button.left - 5}`;
}

// Enter the map from the left, leaving its incoming arrow unobstructed.
// When the button sits beside LunarMap Lite, route under both labels instead.
export function calendarMapConnector(
  calendar: Pick<Anchor, 'x' | 'bottom'>,
  map: Pick<Anchor, 'left' | 'right' | 'top' | 'bottom'>,
  projectBottom: number,
) {
  const start = `M${calendar.x},${calendar.bottom + 5}`;
  const y = (map.top + map.bottom) / 2;
  if (map.top >= projectBottom && y >= calendar.bottom + 16) {
    return `${start} V${y - 7} q0,7 7,7 H${map.left - 5}`;
  }
  const x = (map.left + map.right) / 2;
  const base = Math.max(calendar.bottom, projectBottom, map.bottom) + 16;
  return `${start} V${base - 7} q0,7 7,7 H${x - 7} q7,0 7,-7 V${map.bottom + 5}`;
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
export function connector(
  from: Anchor,
  to: Anchor,
  width: number,
  relation: 'branch' | 'derived' | 'peer' = 'derived',
): string {
  if (from.row > to.row) return connector(to, from, width, relation);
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
  // The cards can be wider than the stack, so follow the centres of the icons.
  if (from.compact && to.compact && to.row === from.row + 1) {
    const x = (from.left + from.right) / 2;
    const target = (to.left + to.right) / 2;
    return `M${x},${from.bottom + 3} L${target},${to.top - 3}`;
  }
  const x = from.x;
  const y = from.bottom + 5;
  const end = to.top - 5;
  const radius = Math.min(7, Math.max(0, (end - y) / 3));
  const start = `M${x},${y}`;
  if (to.row === from.row + 1) {
    // Branches enter the inner sides of the two discs, leaving their tops
    // free for independent vertical connections from the row above.
    if (relation === 'branch') {
      const dir = Math.sign(to.x - x);
      const side = (dir > 0 ? to.left : to.right) - dir * 7;
      if ((side - x) * dir > 12) {
        return `${start} V${to.coverY - 8} q0,8 ${dir * 8},8 H${side}`;
      }
    }
    // The calendar and map rows are wider than their parent icons on phones.
    // A straight drop can meet their top edge slightly off centre.
    if (
      Math.abs(x - to.x) < 0.5 ||
      (from.side && from.side === to.side && relation === 'derived')
    ) {
      return `${start} V${end}`;
    }
    // Split the peer line off before a web button below the source.
    const middle = (y + end) / 2;
    const turn = from.actionTop
      ? Math.max(y + radius, Math.min(middle, from.actionTop - 12))
      : middle;
    return `${start}${bend(x, to.x, turn, radius)} V${end}`;
  }
  const side = x + to.x < width ? 3 : width - 3;
  return `${start}${bend(x, side, y + 12, radius)}${bend(side, to.x, end - 12, radius)} V${end}`;
}
