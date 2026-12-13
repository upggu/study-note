import { connectViewport } from './viewport';
import { connectMinimap } from './minimap-controller';

// Keep the same live SVG when the legacy player moves into the dialog.
export function connectViewer(host: HTMLElement) {
  const dialog = host.querySelector('dialog')!;
  const scene = host.querySelector<HTMLElement>('[data-scene]')!;
  const drawing = scene.querySelector<HTMLElement>('.drawing')!;
  const open = drawing.querySelector<HTMLButtonElement>('[data-open]')!;
  const output = dialog.querySelector<HTMLOutputElement>('[data-scale]')!;
  const home = host.querySelector<HTMLElement>('[data-home]')!;
  const expanded = dialog.querySelector('[data-expanded]')!;
  const events = new AbortController();
  let session: AbortController;

  open.addEventListener('click', () => {
    home.style.minHeight = home.offsetHeight + 'px';
    expanded.append(scene);
    drawing.tabIndex = 0;
    dialog.showModal();
    session = new AbortController();
    const options = { signal: session.signal };
    drawing.addEventListener('viewportchange', event => {
      const { scale } = (event as CustomEvent).detail;
      output.value = Math.round(scale * 100) + '%';
      dialog.querySelector<HTMLButtonElement>('[data-zoom="out"]')!.disabled = scale <= 1;
      dialog.querySelector<HTMLButtonElement>('[data-zoom="in"]')!.disabled = scale >= 5;
    }, options);
    const viewport = connectViewport(drawing, session.signal);
    connectMinimap(dialog, viewport, session.signal);
    dialog.querySelector('[data-fit]')!.addEventListener('click', viewport.fit, options);
    for (const button of dialog.querySelectorAll<HTMLButtonElement>('[data-zoom]')) {
      button.addEventListener('click', () => viewport.zoom(button.dataset.zoom === 'in' ? 1.25 : .8), options);
    }
    dialog.querySelector<HTMLButtonElement>('[data-close]')!.focus();
  }, { signal: events.signal });

  function restore() {
    session.abort();
    home.append(scene);
    home.style.removeProperty('min-height');
    drawing.removeAttribute('tabindex');
    if (host.isConnected) open.focus({ preventScroll: true });
  }
  dialog.addEventListener('close', restore, { signal: events.signal });
  dialog.querySelector('[data-close]')!.addEventListener('click', () => dialog.close(), { signal: events.signal });
  return () => {
    events.abort();
    if (dialog.open) {
      dialog.close();
      restore();
    }
  };
}

export function connectInlineMap(host: HTMLElement) {
  const map = host.querySelector<HTMLElement>('[data-map]')!;
  const canvas = map.querySelector<HTMLElement>('[data-canvas]')!;
  const toggle = host.querySelector<HTMLButtonElement>('[data-map-zoom]')!;
  const events = new AbortController();
  const { signal } = events;
  canvas.addEventListener('viewportchange', () => {
    const zoomed = canvas.hasAttribute('data-zoomed');
    toggle.textContent = zoomed ? '전체 보기' : '확대';
    toggle.setAttribute('aria-pressed', String(zoomed));
  }, { signal });
  const viewport = connectViewport(canvas, signal);
  connectMinimap(map, viewport, signal);
  toggle.addEventListener('click', () => viewport.scale > 1 ? viewport.fit() : viewport.zoom(2), { signal });
  canvas.addEventListener('dblclick', event => {
    if (viewport.scale > 1) viewport.fit();
    else viewport.zoom(2, { x: event.clientX, y: event.clientY });
  }, { signal });
  canvas.addEventListener('keydown', event => {
    if (event.key === 'Escape') viewport.fit();
  }, { signal });
  return () => events.abort();
}
