import { withBase } from '../../../../utils/site-path.mjs';
import { compileLesson, type Lesson } from './lesson.ts';
import { checked, diagramSchema, inScene, lessonSchema } from './validation.ts';
import { buildLayout, parseModel } from './isoflow.ts';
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

type Model = ReturnType<typeof parseModel>;

// Keys include the deck even when two decks use the same scene and view IDs.
export function indexScenes(entries: Record<string, unknown>, base = '/') {
  const files = new Map<string, Model>();
  const manifests = new Map<string, unknown>();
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
    const source = data as { view?: string; views?: { id: string }[] } | null;
    const context = `${key}.${kind}.json view ${source?.view ?? source?.views?.[0]?.id ?? '?'}`;
    if (kind === 'lesson') scripts.set(key, inScene(context, () => checked(lessonSchema, data)));
    else if (kind === 'diagram') {
      manifests.set(key, data);
      roots.add(key);
    } else {
      inScene(context, () => parseModel(data));
      const model = data as Model; // Retain editor metadata omitted by Isoflow's parser.
      const icons = model.icons.map(icon => {
        const id = icon.url.match(/^\/isopacks\/([\w&-]+)\.svg$/)?.[1];
        if (id) packIds.add(id);
        return { ...icon, url: withBase(icon.url, base) };
      });
      files.set(key, { ...model, icons });
      if (!name.includes('/') && model.views.length === 1) roots.add(key);
    }
  }

  const diagrams = new Map<string, ReturnType<typeof loadDiagram>>();
  for (const key of roots) diagrams.set(key, loadDiagram(key, manifests.get(key), files, base));
  const lessons = new Map<string, { lesson: Lesson; model: Model }>();
  for (const [key, lesson] of scripts) {
    const standalone = files.get(key);
    const layer = diagrams.get(key)?.models.find(m => m.id === lesson.view);
    const model = standalone?.views.some(view => view.id === lesson.view) ? standalone : layer?.model;
    if (!model) throw new Error(`Missing Isoflow model for ${key}.lesson.json view ${lesson.view}`);
    inScene(`${key}.lesson.json view ${lesson.view}`, () => compileLesson(lesson, buildLayout(model, lesson.view)));
    lessons.set(key, { lesson, model });
  }
  return { diagrams, lessons, packIds };
}

export function loadDiagram(key: string, manifest: unknown, files: Map<string, Model>, base = '/') {
  const root = files.get(key);
  const input = manifest === undefined ? { view: root?.views[0]?.id } : manifest;
  const context = `${key}.diagram.json view ${(input as Diagram | null)?.view ?? '?'}`;
  const source = inScene(context, () => checked(diagramSchema, input));
  const notes = Object.entries(source.notes ?? {}).map(([id, note]) =>
    [id, { ...note, href: withBase(note.href, base) }] as const);
  const diagram: Diagram = { ...source, notes: Object.fromEntries(notes) };
  const tree = inScene(context + ' details', () => viewTree(diagram.view, diagram.details ?? []));
  const models = tree.map(({ id, level, children }) => {
    const file = id + '.isoflow.json';
    const layer = manifest === undefined ? undefined : files.get(key + '/' + id);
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
  validateOptions(context, diagram, models);
  return { diagram, models };
}

function validateOptions(context: string, diagram: Diagram, models: { id: string; model: Model }[]) {
  for (const field of ['viewOptions', 'notes'] as const) {
    for (const id of Object.keys(diagram[field] ?? {})) {
      if (!models.some(view => view.id === id)) throw new Error(`${context}: ${field} unknown view ${id}`);
    }
  }
  for (const { id, model } of models) {
    const options = diagram.viewOptions?.[id];
    if (!options) continue;
    const view = model.views[0];
    const path = `${context} viewOptions.${id}`;
    for (const field of ['labels', 'badges', 'labelPositions', 'buttonPositions', 'labelColors', 'iconSizes'] as const) {
      for (const node of Object.keys(options[field] ?? {})) {
        if (!view.items.some(item => item.id === node)) throw new Error(`${path}.${field}: unknown node ${node}`);
      }
    }
    for (const field of ['routeLabels', 'routeOffsets', 'dashedLinks'] as const) {
      const ids = field === 'dashedLinks' ? options.dashedLinks ?? [] : Object.keys(options[field] ?? {});
      for (const route of ids) {
        if (!view.connectors?.some(link => link.id === route)) throw new Error(`${path}.${field}: unknown connector ${route}`);
      }
    }
    for (const [node, icon] of Object.entries(options.badges ?? {})) {
      if (!model.icons.some(i => i.id === icon)) throw new Error(`${path}.badges.${node}: Unknown badge ${icon}`);
    }
  }
}

export function buildFloors({ diagram, models }: ReturnType<typeof loadDiagram>) {
  checked(diagramSchema, diagram);
  validateOptions(diagram.view, diagram, models);
  const offsets = new Map([[diagram.view, 0]]);
  return models.map(({ id, model, level, children }) => {
    const layout = buildLayout(model, id);
    const options = diagram.viewOptions?.[id] ?? {};
    const style = floorStyle(level, options.floor?.style ?? diagram.floor?.style);
    // Fixed projections cannot move their top row down to accommodate the heading.
    const headingY = level > 1 ? 111 : style === 'platform' && options.projection ? 22 : 35;
    const floor = layoutFloor(layout.nodes, options, children.map(c => c.target), layout.routes, headingY);
    const platform = style === 'platform' ? platformGeometry(floor.width, floor.height, floor.headingY) : undefined;
    const badges = new Map(Object.entries(options.badges ?? {}).map(([node, iconId]) =>
      [node, model.icons.find(icon => icon.id === iconId)!.url] as const));
    const offset = offsets.get(id)!;
    const nextOffset = floor.height - 32;
    for (const child of children) offsets.set(child.view, offset + nextOffset);
    return { ...floor, style, platform, id, name: model.views[0].name ?? id, options, badges,
      level, children, offset, nextOffset, height: offset + floor.height };
  });
}
