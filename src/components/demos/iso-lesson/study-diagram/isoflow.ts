import iso from 'isoflow/dist/standaloneExports.js';

import { checked, modelSchema } from './validation.ts';
import { tileX, tileY } from './iso-tile.ts';

interface Point { x: number; y: number }

// Isoflow 1.1.1 projects a 100-unit tile to a 141.5 by 81.9 diamond.
function project({ x, y }: Point): Point {
  return { x: (x - y) * tileX, y: -(x + y) * tileY };
}

function uniqueIds<T extends { id: string }>(items: T[], path: string) {
  const ids = new Map<string, T>();
  for (const item of items) {
    if (ids.has(item.id)) throw new Error(`${path}: duplicate ID ${item.id}`);
    ids.set(item.id, item);
  }
  return ids;
}

export function parseModel(input: unknown) {
  const model = checked(modelSchema, input);
  uniqueIds(model.items, 'items');
  uniqueIds(model.icons, 'icons');
  uniqueIds(model.colors, 'colors');
  uniqueIds(model.views, 'views');
  for (const view of model.views) {
    const path = 'views.' + view.id;
    uniqueIds(view.items, path + '.items');
    const tiles = new Map<string, string>();
    for (const { id, tile } of view.items) {
      const key = tile.x + ',' + tile.y;
      if (tiles.has(key)) throw new Error(`${path}.items.${id}.tile: ${key} occupied by ${tiles.get(key)}`);
      tiles.set(key, id);
    }
    const links = view.connectors ?? [];
    uniqueIds(links, path + '.connectors');
    const anchors = uniqueIds(links.flatMap(link => link.anchors), path + '.connectors.anchors');
    for (const link of links) {
      const from = link.anchors[0].ref.item;
      const to = link.anchors.at(-1)!.ref.item;
      if (!from || !to || from === to) {
        throw new Error(`${path}.connectors.${link.id}.anchors: expected distinct ref.item endpoints (${from}, ${to})`);
      }
      for (const anchor of link.anchors) {
        const seen = new Set<string>([anchor.id]);
        let ref = anchor.ref.anchor;
        while (ref) {
          const target = anchors.get(ref);
          if (!target || seen.has(ref)) {
            throw new Error(`${path}.connectors.${link.id}.anchors.${anchor.id}.ref.anchor: ${target ? 'cyclic' : 'unknown'} ${ref}`);
          }
          seen.add(ref);
          ref = target.ref.anchor;
        }
      }
    }
  }
  // Isoflow checks editor-specific fields, item/icon, anchor/item and connector/color references.
  return iso.modelSchema.parse(model);
}

export function buildLayout(input: unknown, viewId: string) {
  const model = parseModel(input);
  const view = model.views.find(v => v.id === viewId);
  if (!view) throw new Error('Unknown Isoflow view: ' + viewId);
  const nodes = view.items.map(placement => {
    const item = model.items.find(i => i.id === placement.id);
    const icon = model.icons.find(i => i.id === item?.icon);
    if (!item || !icon) throw new Error('Missing item or icon: ' + placement.id);
    return { id: item.id, name: item.name ?? item.id, url: icon.url, isIsometric: icon.isIsometric ?? false,
      point: project(placement.tile), labelHeight: placement.labelHeight };
  }).sort((a, b) => a.point.y - b.point.y);

  const routes = (view.connectors ?? []).map(link => {
    const from = link.anchors.at(0)?.ref.item;
    const to = link.anchors.at(-1)?.ref.item;
    if (!from || !to) throw new Error('Playback needs item endpoints: ' + link.id);
    const state = iso.reducers.syncConnector(link.id, {
      viewId, state: { model, scene: iso.INITIAL_SCENE_STATE }
    });
    const path = state.scene.connectors[link.id]?.path;
    if (!path?.tiles.length) throw new Error('Invalid Isoflow route: ' + link.id);
    const points = path.tiles.map(tile => project({
      x: path.rectangle.from.x - tile.x, y: path.rectangle.from.y - tile.y
    }));
    return { id: link.id, from, to, points, hasWaypoint: link.anchors.length > 2, style: link.style, description: link.description,
      color: model.colors.find(c => c.id === link.color)?.value ?? '#a5b8f3', width: link.width ?? 10 };
  });
  return { nodes, routes };
}

// Structure diagrams size icons per floor. Only playback uses fixed image bounds.
export function playbackLayout(input: unknown, viewId: string) {
  const layout = buildLayout(input, viewId);
  const nodes = layout.nodes.map(node => ({
    ...node,
    labelHeight: node.labelHeight ?? (node.isIsometric ? 104 : tileY) + 30,
  }));
  return { ...layout, nodes };
}

export type IsoLayout = ReturnType<typeof buildLayout>;

export function pathData(points: Point[]) {
  return points.map((p,i) => (i ? 'L' : 'M') + p.x + ' ' + p.y).join(' ');
}

export function dashArray(route: Pick<IsoLayout['routes'][number], 'style' | 'width'>, normalized?: Point[]) {
  if (!route.style || route.style === 'SOLID') return;
  // Playback uses pathLength=1 for its independently animated trail.
  const length = normalized?.reduce((sum, p, i) => i
    ? sum + Math.hypot(p.x - normalized[i-1].x, p.y - normalized[i-1].y) : sum, 0) ?? 1;
  const width = route.width / length;
  return route.style === 'DOTTED' ? '0 ' + 1.8 * width : 2 * width + ' ' + 2 * width;
}
