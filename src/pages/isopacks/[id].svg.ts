import type { APIRoute } from 'astro';
import { commonIcons, packIcon } from '../../components/demos/iso-lesson/study-diagram/icon-packs';
import { packIds } from '../../components/demos/iso-lesson/study-diagram/scenes';

export function getStaticPaths() {
  const ids = new Set([...packIds, ...commonIcons.map(icon => icon.id)]);
  return [...ids].map(id => {
    const icon = packIcon(id);
    return { params: { id }, props: { data: icon.url.split(',')[1] } };
  });
}

export const GET: APIRoute = ({ props }) => new Response(Uint8Array.from(atob(props.data), c => c.charCodeAt(0)), {
  headers: { 'Content-Type': 'image/svg+xml' }
});
