// Build-time discovery only. Keep glob imports out of the viewport and player scripts.
import { indexScenes } from './diagram';

const entries = import.meta.glob([
  '/src/content/docs/*/_lessons/*.{diagram,lesson,isoflow}.json',
  '/src/content/docs/*/_lessons/*/*.isoflow.json',
  '/src/examples/_lessons/*.{diagram,lesson,isoflow}.json',
  '/src/examples/_lessons/*/*.isoflow.json',
], { eager: true, import: 'default' });

export const { diagrams, lessons, packIds } = indexScenes(entries, import.meta.env.BASE_URL);

export function scenePaths<T>(sources: Map<string, T>) {
  return Array.from(sources, ([key, props]) => {
    const [deck, scene] = key.split('/');
    return { params: { deck, scene }, props };
  });
}
