import iso from 'isoflow/dist/standaloneExports.js';

interface Point { x: number; y: number }

// Isoflow 1.1.1 projects a 100-unit tile to a 141.5 by 81.9 diamond.
function project({ x, y }: Point): Point {
  return { x: (x - y) * 70.75, y: -(x + y) * 40.95 };
}

export function buildLayout(input: unknown, viewId: string) {
  const model = iso.modelSchema.parse(input);
  const view = model.views.find(v => v.id === viewId);
  if (!view) throw new Error('Unknown Isoflow view: ' + viewId);
  const nodes = view.items.map(placement => {
    const item = model.items.find(i => i.id === placement.id);
    const icon = model.icons.find(i => i.id === item?.icon);
    if (!item || !icon) throw new Error('Missing item or icon: ' + placement.id);
    return { id: item.id, name: item.name ?? item.id, url: icon.url,
      point: project(placement.tile), labelHeight: placement.labelHeight ?? 20 };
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
    return { id: link.id, from, to, points, description: link.description,
      color: model.colors.find(c => c.id === link.color)?.value ?? '#38749a', width: link.width ?? 10 };
  });
  return { nodes, routes };
}

export type IsoLayout = ReturnType<typeof buildLayout>;
