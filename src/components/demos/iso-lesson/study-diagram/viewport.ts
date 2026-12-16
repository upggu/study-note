import { mapWidth } from './detail-layout';
import { visibleRegion } from './minimap';

type Point = { x: number; y: number };
function screenBounds(frame: Element | null) {
  // 본문에 펼친 구조도는 바깥 문서가 세로로 이동한다. 화면 경계는 그림과 같은 iframe 좌표로 바꾼다.
  const owner = frame ? window.parent : window;
  const viewport = owner.visualViewport;
  const rect = frame?.getBoundingClientRect();
  return {
    left: (viewport?.offsetLeft ?? 0) - (rect?.left ?? 0),
    top: (viewport?.offsetTop ?? 0) - (rect?.top ?? 0),
    width: viewport?.width ?? owner.innerWidth, height: viewport?.height ?? owner.innerHeight
  };
}

// The SVG keeps its scene coordinates. All camera operations use client pixels.
export function connectViewport(canvas: HTMLElement, signal: AbortSignal, mode: 'page' | 'container' | 'player' = 'player') {
  const page = mode === 'page';
  const frame = page && window.frameElement?.hasAttribute('data-scene-frame') ? window.frameElement : null;
  const scrollWindow = frame ? window.parent : window;
  const svg = canvas.querySelector('svg')!;
  const box = svg.viewBox.baseVal;
  const options = { signal };
  const pointers = new Map<number, Point>();
  let scale = 1;
  let fitting = mode === 'player';
  let minScale = 1;
  let dragging = false;

  function screen() {
    const rect = canvas.getBoundingClientRect();
    const browser = screenBounds(frame);
    const left = Math.max(rect.left, browser.left);
    const top = page ? browser.top : Math.max(rect.top, browser.top);
    return {
      left, top,
      width: Math.max(0, Math.min(rect.left + canvas.clientWidth, browser.left + browser.width) - left),
      height: page ? browser.height : Math.max(0, Math.min(rect.top + canvas.clientHeight, browser.top + browser.height) - top)
    };
  }

  function move(left: number, top: number) {
    canvas.scrollBy({ left, top: page ? 0 : top, behavior: 'instant' });
    if (page && top) scrollWindow.scrollBy({ top, behavior: 'instant' });
  }

  function render() {
    const width = canvas.clientWidth;
    const height = page ? screenBounds(frame).height : canvas.clientHeight;
    if (!width || !height) return;
    const fitScale = Math.min(width / box.width, height / box.height);
    const base = mode === 'player' ? fitScale : width / mapWidth;
    minScale = Math.min(1, fitScale / base);
    if (fitting) scale = minScale;
    const factor = base * scale;
    svg.style.width = box.width * factor + 'px';
    svg.style.height = box.height * factor + 'px';
    canvas.toggleAttribute('data-zoomed', factor > fitScale + .001);
    canvas.dispatchEvent(new CustomEvent('viewportchange', { detail: { scale, fitting } }));
  }

  function fit() {
    fitting = true;
    render();
    canvas.scrollTo(0, 0);
    if (page) svg.scrollIntoView({ block: 'nearest' });
  }

  function center() {
    const rect = svg.getBoundingClientRect();
    const region = visibleRegion(rect, screen());
    return { x: rect.left + (region.left + region.width / 2) * rect.width,
      y: rect.top + (region.top + region.height / 2) * rect.height };
  }

  // Keep the same scene point under the cursor or moving pinch midpoint.
  function zoom(factor: number, from = center(), to = from) {
    const before = svg.getBoundingClientRect();
    if (factor !== 1) {
      scale = Math.min(5, Math.max(minScale, scale * factor));
      fitting = scale <= minScale;
      render();
    }
    const after = svg.getBoundingClientRect();
    move(after.left + (from.x - before.left) * after.width / before.width - to.x,
      after.top + (from.y - before.top) * after.height / before.height - to.y);
  }

  function gesture() {
    const [a, b = a] = pointers.values();
    return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, distance: Math.hypot(b.x-a.x, b.y-a.y) };
  }
  canvas.addEventListener('wheel', event => {
    if (!event.ctrlKey && !event.metaKey) return;
    event.preventDefault();
    const unit = event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? canvas.clientHeight : 1;
    zoom(Math.exp(-event.deltaY * unit * .002), { x: event.clientX, y: event.clientY });
  }, { signal, passive: false });
  // Keep vertical pinches on the drawing even when pan-y allows native scrolling.
  canvas.addEventListener('touchstart', event => {
    if (event.touches.length === 2 && event.cancelable) event.preventDefault();
  }, { signal, passive: false });
  canvas.addEventListener('pointerdown', event => {
    if (event.button || pointers.size >= 2) return;
    if (!pointers.size) dragging = false;
    pointers.set(event.pointerId, { x: event.clientX, y: event.clientY });
    (event.target as Element).setPointerCapture(event.pointerId);
  }, options);
  canvas.addEventListener('pointermove', event => {
    const prev = pointers.get(event.pointerId);
    if (!prev || (!dragging && Math.hypot(event.clientX-prev.x, event.clientY-prev.y) < 4)) return;
    dragging = true;
    // Native scrolling at fit can continue from the iframe to its parent.
    if (event.pointerType === 'touch' && pointers.size === 1 && !canvas.hasAttribute('data-zoomed')) {
      pointers.set(event.pointerId, { x: event.clientX, y: event.clientY });
      return;
    }
    const before = gesture();
    pointers.set(event.pointerId, { x: event.clientX, y: event.clientY });
    const after = gesture();
    zoom(before.distance && after.distance ? after.distance / before.distance : 1, before, after);
  }, options);
  canvas.addEventListener('click', event => {
    if (dragging && event.detail) event.stopPropagation();
  }, { signal, capture: true });
  for (const name of ['pointerup', 'pointercancel', 'lostpointercapture'] as const) {
    canvas.addEventListener(name, event => pointers.delete(event.pointerId), options);
  }
  canvas.addEventListener('keydown', event => {
    const steps: Record<string, [number, number]> = {
      ArrowLeft: [-40, 0], ArrowRight: [40, 0], ArrowUp: [0, -40], ArrowDown: [0, 40]
    };
    if (!Object.hasOwn(steps, event.key)) return;
    event.preventDefault();
    move(...steps[event.key]);
  }, options);
  const observer = new ResizeObserver(render);
  observer.observe(canvas);
  scrollWindow.addEventListener('resize', render, options);
  signal.addEventListener('abort', () => {
    observer.disconnect();
    svg.style.removeProperty('width');
    svg.style.removeProperty('height');
    canvas.removeAttribute('data-zoomed');
  });
  render();
  return { svg, canvas, scrollWindow, move, screen, zoom, fit, render, get scale() { return scale; } };
}
export type Viewport = ReturnType<typeof connectViewport>;
