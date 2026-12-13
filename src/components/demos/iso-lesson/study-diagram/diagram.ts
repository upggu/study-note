import { withBase } from '../../../../utils/site-path.mjs';
import type { Lesson } from './lesson';
import { buildLayout } from './isoflow.ts';
import { viewTree, layoutFloor, type DetailLink, type DetailOptions } from './detail-layout.ts';
import { floorStyle, platformGeometry, type FloorOptions } from './floor.ts';
import type { MinimapOptions } from './minimap';

export interface Diagram {
  view: string;
  title?: string;
  description?: string;
  details?: DetailLink[];
  notes?: Record<string, { text: string; href?: string; label?: string }>;
  minimap?: MinimapOptions;
  floor?: FloorOptions;
  viewOptions?: Record<string, DetailOptions>;
}

interface Model {
  icons: { id: string; url: string }[];
  views: { id: string; name?: string; connectors?: { id: string }[]; items: { id: string }[] }[];
}

// Keys include the deck even when two decks use the same scene and view IDs.
export function indexScenes(entries: Record<string, unknown>, base = '/') {
  const files = new Map<string, Model>();
  const manifests = new Map<string, Diagram>();
  const scripts = new Map<string, Lesson>();
  const packIds = new Set<string>();
  const roots = new Set<string>();
  const directories = new Map<string, string>();
  for (const [path, data] of Object.entries(entries)) {
    const match = path.match(/^(.+\/([^/]+))\/_lessons\/([^/]+(?:\/[^/]+)?)\.(diagram|lesson|isoflow)\.json$/);
    if (!match) throw new Error('Invalid scene path: ' + path);
    const [, directory, deck, name, kind] = match;
    if (directories.has(deck) && directories.get(deck) !== directory) throw new Error('Duplicate deck: ' + deck);
    directories.set(deck, directory);
    const key = deck + '/' + name;
    if (kind === 'lesson') scripts.set(key, data as Lesson);
    else if (kind === 'diagram') {
      const diagram = data as Diagram;
      const notes = Object.entries(diagram.notes ?? {}).map(([id, note]) =>
        [id, { ...note, href: withBase(note.href, base) }]);
      manifests.set(key, { ...diagram, notes: Object.fromEntries(notes) });
      roots.add(key);
    } else {
      const model = data as Model;
      const icons = model.icons.map(icon => {
        const id = icon.url.match(/^\/isopacks\/([\w-]+)\.svg$/)?.[1];
        if (id) packIds.add(id);
        return { ...icon, url: withBase(icon.url, base) };
      });
      files.set(key, { ...model, icons });
      if (!name.includes('/') && model.views.length === 1) roots.add(key);
    }
  }

  const diagrams = new Map<string, ReturnType<typeof loadDiagram>>();
  for (const key of roots) diagrams.set(key, loadDiagram(key, manifests.get(key), files));
  const lessons = new Map<string, { lesson: Lesson; model: Model }>();
  for (const [key, lesson] of scripts) {
    const standalone = files.get(key);
    const layer = diagrams.get(key)?.models.find(m => m.id === lesson.view);
    const model = standalone?.views.some(view => view.id === lesson.view) ? standalone : layer?.model;
    if (!model) throw new Error('Missing Isoflow model for ' + key);
    lessons.set(key, { lesson, model });
  }
  return { diagrams, lessons, packIds };
}

export function loadDiagram(key: string, manifest: Diagram | undefined, files: Map<string, Model>) {
  const root = files.get(key);
  const diagram: Diagram = manifest ?? { view: root!.views[0].id };
  if (diagram.minimap?.mode && !['auto', 'hidden', 'always'].includes(diagram.minimap.mode)) {
    throw new Error('Unknown minimap mode: ' + diagram.minimap.mode);
  }
  const models = viewTree(diagram.view, diagram.details ?? []).map(({ id, level, children }) => {
    const file = id + '.isoflow.json';
    const layer = manifest && files.get(key + '/' + id);
    const model = layer ?? (level === 1 ? root : undefined);
    if (!model || model.views.length !== 1 || model.views[0].id !== id) {
      throw new Error(`Expected a single view named ${id} in ${key}/${file}`);
    }
    for (const { target } of children) {
      if (!model.views[0].items.some(item => item.id === target)) {
        throw new Error(`Unknown detail target ${target} in ${key}/${file}`);
      }
    }
    return { id, file, model, level, children };
  });
  return { diagram, models };
}

export function buildFloors({ diagram, models }: ReturnType<typeof loadDiagram>) {
  const offsets = new Map([[diagram.view, 0]]);
  return models.map(({ id, model, level, children }) => {
    const layout = buildLayout(model, id);
    const options = diagram.viewOptions?.[id] ?? {};
    const style = floorStyle(level, options.floor?.style ?? diagram.floor?.style);
    // Fixed projections cannot move their top row down to accommodate the heading.
    const headingY = level > 1 ? 111 : style === 'platform' && options.projection ? 22 : 35;
    const floor = layoutFloor(layout.nodes, options, children.map(c => c.target), layout.routes, headingY);
    const platform = style === 'platform' ? platformGeometry(floor.width, floor.height, floor.headingY) : undefined;
    const badges = new Map(Object.entries(options.badges ?? {}).map(([node, iconId]) => {
      const icon = model.icons.find(icon => icon.id === iconId);
      if (!icon) throw new Error(`Unknown badge for ${id}/${node}: ${iconId}`);
      return [node, icon.url] as const;
    }));
    const offset = offsets.get(id)!;
    const nextOffset = floor.height - 32;
    for (const child of children) offsets.set(child.view, offset + nextOffset);
    return { ...floor, style, platform, id, name: model.views[0].name ?? id, options, badges,
      level, children, offset, nextOffset, height: offset + floor.height };
  });
}
