import { readFileSync } from 'node:fs';
import isoflow from '@isoflow/isopacks/dist/isoflow.js';
import kubernetes from '@isoflow/isopacks/dist/kubernetes.js';
import aws from '@isoflow/isopacks/dist/aws.js';
import azure from '@isoflow/isopacks/dist/azure.js';
import gcp from '@isoflow/isopacks/dist/gcp.js';
import labels from '../../../../icons.json' with { type: 'json' };

type Pack = typeof isoflow;
function unwrap(module: Pack | { default: Pack }) {
  return 'default' in module ? module.default : module;
}

// Redis already depicts a stack in perspective. Project the other logos onto the grid.
const technology = { keycloak: false, postgresql: false, redis: true, nginx: false };

// Build-time only. The browser receives local URLs for the selected SVGs.
const packs = [isoflow, kubernetes, aws, azure, gcp].map(unwrap);
const byId = new Map(packs.flatMap(pack =>
  pack.icons.map(icon => [icon.id, { ...icon, collection: pack.name }] as const)));

for (const [id, isIsometric] of Object.entries(technology)) {
  const svg = readFileSync(`src/icons/technology/${id}.svg`, 'base64');
  byId.set(id, { id, name: id, collection: 'Technology', isIsometric, url: 'data:image/svg+xml;base64,' + svg });
}

export const packIconIds = [...packs.flatMap(pack => pack.icons.map(icon => icon.id)), ...Object.keys(technology)];

export function packIcon(id: string) {
  const icon = byId.get(id);
  if (!icon?.url.startsWith('data:image/svg+xml;base64,')) {
    throw new Error(`Missing SVG in icon packs: ${id}`);
  }
  return icon;
}

export const commonIcons = Object.entries(labels).map(([id, name]) => {
  const { isIsometric, collection } = packIcon(id);
  return { id, name, collection, url: `/isopacks/${id}.svg`, isIsometric };
});
