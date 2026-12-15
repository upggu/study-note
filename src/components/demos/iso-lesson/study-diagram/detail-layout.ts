import { tileX, tileY, tileSlope } from './iso-tile.ts';
import type { FloorOptions } from './floor';
import type { IsoLayout } from './isoflow';

export const mapWidth = 820;

export interface DetailOptions {
  floor?: FloorOptions;
  badges?: Record<string, string>;
  labels?: Record<string, string>;
  labelColors?: Record<string, string>;
  routeLabels?: Record<string, string>;
  routeOffsets?: Record<string, { x?: number; y?: number; labelX?: number; labelY?: number }>;
  textFont?: string;
  minWidth?: number;
  rowGap?: number;
  projection?: { x: number; y: number; tileX: number; tileY?: number; planeX?: number; planeY?: number; radius?: number };
  iconSize?: number;
  iconSizes?: Record<string, number>;
  buttonPositions?: Record<string, string>;
  labelPositions?: Record<string, string>;
  dashedLinks?: string[];
}

// Estimate the larger mobile text before SVG fonts are available.
function textWidth(text = '') {
  return Array.from(text).reduce((w, c) => w + (/[ ·]/.test(c) ? 7 : c.charCodeAt(0) > 255 ? 25 : 16), 0);
}

export function layoutFloor(nodes: IsoLayout['nodes'], options: DetailOptions = {}, targets: string[] = [], routes: IsoLayout['routes'] = [], headingY = 35) {
  if (!nodes.length) throw new Error('Empty diagram view');
  const projection = options.projection;
  if (projection) {
    for (const key of ['x', 'y', 'tileX', 'tileY', 'planeX', 'planeY', 'radius'] as const) {
      const value = projection[key];
      if (value === undefined && !['x', 'y', 'tileX'].includes(key)) continue;
      if (value === undefined || !Number.isFinite(value) || (['tileX', 'tileY', 'radius'].includes(key) && value <= 0)) {
        throw new Error('Invalid projection.' + key);
      }
    }
  }
  const compact = !projection && nodes.length > 3;
  const autoSize = Math.min(118, Math.max(52, Math.round(220 / Math.sqrt(nodes.length))));
  const rows = [...new Set(nodes.map(n => n.point.y))].sort((a, b) => a - b);
  const xs = nodes.map(n => n.point.x);
  const min = Math.min(...xs), max = Math.max(...xs);
  const items = nodes.map(node => {
    const size = options.iconSizes?.[node.id] ?? options.iconSize ?? autoSize;
    if (!Number.isFinite(size) || size <= 0) throw new Error('Invalid icon size: ' + node.id);
    const labelPosition = options.labelPositions?.[node.id] ?? 'above';
    if (!['above', 'right', 'below'].includes(labelPosition)) throw new Error('Invalid label position: ' + node.id);
    const labelWidth = Math.max(textWidth(node.name), textWidth(options.labels?.[node.id]) * 21 / 25) + 26;
    const iconHeight = node.isIsometric ? size : size * tileSlope;
    const iconY = node.isIsometric ? (compact ? -8 : -32) - size / 2 : -iconHeight / 2;
    const lift = Math.max(-iconY + 18, node.labelHeight ?? 0, node.isIsometric ? 0 : 48);
    const plateHeight = options.labels?.[node.id] && !targets.includes(node.id) ? 67 : 40;
    const detail = targets.includes(node.id);
    const radius = Math.max(size * .6, detail ? 58 : 0);
    const extent = Math.max(radius, labelPosition === 'right' ? size / 2 + 16 + labelWidth : labelWidth / 2,
      detail ? 92 : 0);
    return { ...node, size, labelPosition, radius, extent, iconY, iconHeight, lift, plateHeight, labelWidth };
  });
  const margin = Math.max(160, ...items.map(n => n.extent + 20));
  let width = Math.max(mapWidth, options.minWidth ?? 0, projection ? 0 : 2 * margin);
  let scale = max === min ? 1 : (width - 2 * margin) / (max - min);
  for (const y of rows) {
    const row = items.filter(n => n.point.y === y).sort((a,b) => a.point.x - b.point.x);
    for (let i = 1; i < row.length; i++) {
      const distance = row[i].point.x - row[i-1].point.x;
      if (!distance) throw new Error('Duplicate tile: ' + row[i].id);
      scale = Math.max(scale, (row[i].extent + row[i-1].extent + 32) / distance);
    }
  }
  // In a single row, leave enough room between ports for the protocol text.
  for (const route of routes) {
    const a = items.find(n => n.id === route.from);
    const b = items.find(n => n.id === route.to);
    if (!a || !b || a === b) throw new Error('Invalid route endpoints: ' + route.id);
    if (a.point.y !== b.point.y) continue;
    const label = Math.max(textWidth(route.description), textWidth(options.routeLabels?.[route.id])) * 21 / 25;
    scale = Math.max(scale, ((a.size + b.size) / 2 + label + 24) / Math.abs(a.point.x - b.point.x));
  }
  const headroom = Math.max(...items.map(n => n.labelPosition === 'above' ? n.lift + n.plateHeight : -n.iconY));
  const footroom = Math.max(...items.map(n => n.iconY + n.iconHeight +
    (n.labelPosition === 'below' ? 18 + n.plateHeight : 0) + (targets.includes(n.id) ? 54 : 0)));
  // Preserve Isoflow's projection on both axes. Only separate rows further
  // where nodes would collide or the author has requested extra clearance.
  const rowY = new Map<number, number>();
  const first = headroom + headingY + 54;
  const gap = headroom + footroom + 32;
  for (const [i, y] of rows.entries()) {
    const previous = rows[i - 1];
    const natural = i ? rowY.get(previous)! + (y - previous) * scale : first;
    let top = i ? Math.max(natural, rowY.get(previous)! + (options.rowGap ?? 0)) : first;
    for (const node of items.filter(n => n.point.y === y)) {
      for (const other of items) {
        const distance = Math.abs(node.point.x - other.point.x) * scale;
        if (other.point.y >= y || distance + 1e-6 >= node.extent + other.extent) continue;
        top = Math.max(top, rowY.get(other.point.y)! + gap);
      }
    }
    rowY.set(y, top);
  }
  if (!projection) width = Math.ceil(Math.max(width, (max - min) * scale + 2 * margin));
  // Between adjusted rows, interpolate the same projection for every path tile.
  function project(p: Point) {
    if (projection) return {
      x: projection.x + p.x * projection.tileX / tileX,
      y: projection.y + p.y * (projection.tileY ?? projection.tileX * tileSlope) / tileY
    };
    const i = rows.findIndex(y => y >= p.y);
    const high = i < 0 ? rows.at(-1)! : rows[i];
    const low = i > 0 ? rows[i - 1] : high;
    const slope = high === low ? scale : (rowY.get(high)! - rowY.get(low)!) / (high - low);
    return {
      x: width / 2 + (p.x - (min + max) / 2) * scale,
      y: rowY.get(low)! + (p.y - low) * slope
    };
  }
  const placed = items.map(n => ({ ...n, ...project(n.point) }));
  const lines = routes.map(route => edgePath(placed, route, route.points.map(project), options.dashedLinks?.includes(route.id)));

  // Only lift plates over actual horizontal runs, not the chord of a bent path.
  for (const { corners } of lines) {
    for (const [i, a] of corners.entries()) {
      const b = corners[i+1];
      if (!b || a.y !== b.y) continue;
      for (const node of placed) {
        if (node.labelPosition !== 'above' || node.x <= Math.min(a.x, b.x) || node.x >= Math.max(a.x, b.x)) continue;
        const gap = node.y - a.y;
        if (gap >= node.lift - 8 && gap <= node.lift + node.plateHeight + 8) node.lift = gap + 14;
      }
    }
  }
  const positioned = placed.map(n => {
    const above = n.labelPosition === 'above', side = n.labelPosition === 'right';
    const labelX = side ? n.size / 2 + 18 + n.labelWidth / 2 : 0;
    const labelY = side ? -10 : above ? -n.lift - n.plateHeight / 2 : n.iconY + n.iconHeight + 18 + n.plateHeight / 2;
    const left = options.buttonPositions?.[n.id] === 'left';
    const buttonX = left ? -n.size / 2 - 96 : 0;
    const buttonY = left ? n.iconY + n.iconHeight / 2 : above || side
      ? Math.max(58, n.iconY + n.iconHeight + 34) : labelY + n.plateHeight / 2 + 29;
    return { ...n, labelX, labelY, buttonX, buttonY };
  });
  const boxes = positioned.flatMap(n => {
    const bounds = [box(n.x, n.y + n.iconY + n.iconHeight / 2, n.size, n.iconHeight),
      box(n.x + n.labelX, n.y + n.labelY, n.labelWidth, n.plateHeight)];
    if (targets.includes(n.id)) bounds.push(box(n.x + n.buttonX, n.y + n.buttonY, 172, 46));
    return bounds;
  });
  const edges = lines.map(line => placeCaptions(line, options, boxes));
  let height = Math.max(...placed.map(n => n.y)) + Math.max(footroom + 54, ...items.map(n => n.size));
  // Reserve room for off-row waypoints, stroke caps, arrowheads and captions.
  for (const edge of edges) {
    const size = Math.max(22, edge.width * 1.4);
    for (const p of [...edge.corners, edge.tip]) boxes.push(box(p.x, p.y, size + 32, size + 48));
  }
  const padX = Math.ceil(Math.max(0, ...boxes.map(b => 20 - b.left)));
  const padY = Math.ceil(Math.max(0, ...boxes.map(b => headingY + 42 - b.top)));
  width = Math.ceil(Math.max(width, ...boxes.map(b => b.right + 20))) + padX;
  height = Math.ceil(Math.max(height, ...boxes.map(b => b.bottom + 38))) + padY;
  for (const n of positioned) { n.x += padX; n.y += padY; }
  for (const edge of edges) {
    for (const p of [...edge.corners, edge.tip, edge.caption, edge.label]) {
      if (p) { p.x += padX; p.y += padY; }
    }
  }
  const ys = positioned.map(n => n.y);
  const depth = Math.max(...ys) - Math.min(...ys);
  const plane = {
    x: projection?.planeX ?? width / 2, y: projection?.planeY ?? Math.min(...ys),
    radius: projection?.radius ?? width / 2 - 20
  };
  return { nodes: positioned, routes: edges, compact, plane, depth, width, height, headingY };
}

type Point = { x: number; y: number };
const distance = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y);

type Endpoint = Point & { id: string; radius: number; size: number; iconHeight: number };

function edgePath(placed: Endpoint[], route: IsoLayout['routes'][number], points: Point[], dashed = false) {
  const start = placed.find(n => n.id === route.from)!;
  const end = placed.find(n => n.id === route.to)!;
  // Only unanchored straight runs can be diverted around an intervening icon.
  const corners = simplify(points);
  if (corners.length < 2) throw new Error('Empty connector: ' + route.id);
  if (!route.hasWaypoint && corners.length === 2) {
    const dx = end.x - start.x, dy = end.y - start.y;
    const length = Math.hypot(dx, dy);
    const blockers = placed.filter(n => {
      if (n === start || n === end) return false;
      const x = n.x - start.x, y = n.y - start.y;
      const along = (x * dx + y * dy) / length;
      return along > 0 && along < length && Math.abs(y * dx - x * dy) / length < n.radius + route.width / 2;
    });
    if (blockers.length) {
      const offset = Math.max(...blockers.map(n => n.radius * 2 + 32));
      const shift = { x: -dy / length * offset, y: dx / length * offset };
      if (shift.y < 0) { shift.x *= -1; shift.y *= -1; }
      corners.splice(1, 0, ...corners.map(p => ({ x: p.x + shift.x, y: p.y + shift.y })));
    }
  }
  // Clip along the first and last segments, never past a turn.
  const first = corners[0], last = corners.at(-1)!;
  const before = corners.at(-2)!;
  const angle = Math.atan2(last.y - before.y, last.x - before.x) * 180 / Math.PI;
  const origin = inset(first, corners[1], clearance(start, corners[1]));
  const tip = inset(last, before, clearance(end, before));
  const legacyDash = !route.style && dashed;
  const arrow = !legacyDash && distance(tip, corners.length === 2 ? origin : before) > 20;
  corners[0] = origin;
  corners[corners.length - 1] = arrow ? inset(tip, before, 12) : { ...tip };
  return { ...route, corners, tip, angle, arrow, style: legacyDash ? 'DASHED' as const : route.style };
}

function placeCaptions(line: ReturnType<typeof edgePath>, options: DetailOptions, boxes: ReturnType<typeof box>[]) {
  const { id, corners, description } = line;
  const offset = options.routeOffsets?.[id];
  const mid = halfway([...corners.slice(0, -1), line.tip]);
  function caption(text: string | undefined, secondary: boolean) {
    if (!text) return;
    const w = textWidth(text) * 21 / 25 + 8;
    const dx = secondary ? offset?.labelX : offset?.x;
    const dy = secondary ? offset?.labelY : offset?.y;
    const vertical = corners.every(p => p.x === corners[0].x);
    const x = mid.x + (dx ?? 0) + (vertical ? w / 2 + 14 : 0);
    const y = mid.y + (dy ?? 0) + (secondary ? 32 : vertical ? 6 : -17);
    const candidates = [box(x, y - 7, w, 26)];
    if (dx === undefined && dy === undefined) {
      for (const shift of [1, -1]) candidates.push(box(mid.x + shift * (w/2 + 14), mid.y + 29, w, 26));
      for (let i = 1; i <= boxes.length + 1; i++) {
        candidates.push(box(x, y - 7 - i * 34, w, 26), box(x, y - 7 + i * 34, w, 26));
      }
    }
    const chosen = candidates.find(c => !boxes.some(b => overlaps(b,c))) ?? candidates[0];
    boxes.push(chosen);
    return { text, x: chosen.left + w / 2, y: chosen.top + 20 };
  }
  return { ...line, caption: caption(description, false), label: caption(options.routeLabels?.[id], true) };
}

function simplify(points: Point[]) {
  const corners: Point[] = [];
  for (const p of points) {
    const a = corners.at(-2), b = corners.at(-1);
    if (b && !distance(b, p)) continue;
    if (a && b && distance(a,b) + distance(b,p) - distance(a,p) < 1e-7) corners.pop();
    corners.push(p);
  }
  return corners;
}

// Intersect the approach direction with the projected tile diamond.
function clearance(node: Endpoint, toward: Point) {
  if (node.iconHeight === node.size) return node.size / 2 + 4;
  const dx = Math.abs(toward.x - node.x), dy = Math.abs(toward.y - node.y);
  return Math.hypot(dx, dy) / (dx / node.size + dy / node.iconHeight) / 2 + 4;
}

function inset(a: Point, b: Point, size: number) {
  const t = Math.min(.4, size / distance(a,b));
  return { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t };
}

function halfway(points: Point[]) {
  const lengths = points.slice(1).map((p,i) => distance(points[i], p));
  let remaining = lengths.reduce((a,b) => a+b, 0) / 2;
  for (const [i, len] of lengths.entries()) {
    if (remaining <= len) {
      const a = points[i], b = points[i+1];
      return { x: a.x + (b.x-a.x)*remaining/len, y: a.y + (b.y-a.y)*remaining/len };
    }
    remaining -= len;
  }
  return points[0];
}

function box(x: number, y: number, w: number, h: number) {
  return { left: x-w/2, right: x+w/2, top: y-h/2, bottom: y+h/2 };
}

function overlaps(a: ReturnType<typeof box>, b: ReturnType<typeof box>) {
  return a.left < b.right + 5 && b.left < a.right + 5 && a.top < b.bottom + 5 && b.top < a.bottom + 5;
}

export function layoutDetail(nodes: IsoLayout['nodes'], options: DetailOptions = {}) {
  return layoutFloor(nodes, options).nodes;
}

export interface DetailLink { parentView: string; target: string; view: string }

// Flatten the tree in parent-first order so the SVG can draw one layer per view.
export function viewTree(root: string, details: DetailLink[]) {
  const result: { id: string; level: number; children: DetailLink[] }[] = [];
  const seen = new Set<string>();
  function visit(id: string, level: number) {
    if (seen.has(id)) throw new Error('Repeated or cyclic view: ' + id);
    seen.add(id);
    const children = details.filter(d => d.parentView === id);
    if (new Set(children.map(d => d.target)).size !== children.length) {
      throw new Error('Duplicate detail target in ' + id);
    }
    result.push({ id, level, children });
    for (const child of children) visit(child.view, level + 1);
  }
  visit(root, 1);
  const orphan = details.find(d => !seen.has(d.parentView));
  if (orphan) throw new Error('Unreachable parent: ' + orphan.parentView);
  return result;
}

export function toggleBranch(path: string[], parent: string, child: string) {
  const level = path.indexOf(parent);
  if (level < 0) return path;
  const branch = path.slice(0, level + 1);
  if (path[level + 1] !== child) branch.push(child);
  return branch;
}
